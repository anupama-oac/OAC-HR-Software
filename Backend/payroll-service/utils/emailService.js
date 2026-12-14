const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const dotenv = require('dotenv');
const { defaultProvider } = require('@aws-sdk/credential-provider-node');
const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');

const defaultFromEmail = 'aerohr@onboardaero.com';
const defaultRegion = 'ap-south-1';
const authServiceEnvPath = path.resolve(__dirname, '../../auth-service/.env');
const awsCredentialsProvider = defaultProvider();
const encodeBase64Lines = value => value.match(/.{1,76}/g)?.join('\r\n') || '';
const sanitizeHeader = value => String(value).replace(/[\r\n]+/g, ' ');
const sanitizeFilename = value => String(value).replace(/[\r\n"\\/]/g, '_');

async function getSesCredentials() {
  let providerError;
  try {
    return await awsCredentialsProvider();
  } catch (error) {
    providerError = error;
  }

  let authServiceEnv;
  try {
    authServiceEnv = dotenv.parse(await fs.readFile(authServiceEnvPath));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }

    throw new Error(
      'AWS credentials were unavailable from the SDK providers and auth-service/.env was not found.',
      { cause: providerError }
    );
  }

  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN } = authServiceEnv;
  if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY) {
    throw new Error(
      'AWS credentials were unavailable from the SDK providers and auth-service/.env is missing required credentials.',
      { cause: providerError }
    );
  }

  return {
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY,
    ...(AWS_SESSION_TOKEN ? { sessionToken: AWS_SESSION_TOKEN } : {})
  };
}

async function sendEmail({ to, subject, html, text, attachments = [] }) {
  const from = sanitizeHeader(process.env.SES_FROM_EMAIL || defaultFromEmail);
  const recipient = sanitizeHeader(to);
  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || defaultRegion;
  const endpoint = process.env.AWS_SES_ENDPOINT || `https://email.${region}.api.aws`;

  if (typeof html !== 'string' || typeof text !== 'string' || !text.trim()) {
    throw new Error('Email HTML and plain-text content are required.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error('SES_FROM_EMAIL must be a valid, verified sender address.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error('A valid recipient email address is required.');
  }

  const boundary = `=_OAC_${crypto.randomBytes(16).toString('hex')}`;
  const alternativeBoundary = `=_OAC_ALT_${crypto.randomBytes(16).toString('hex')}`;
  const messageParts = [
    `--${boundary}`,
    `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
    '',
    `--${alternativeBoundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64Lines(Buffer.from(text, 'utf8').toString('base64')),
    `--${alternativeBoundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64Lines(Buffer.from(html, 'utf8').toString('base64')),
    `--${alternativeBoundary}--`
  ];

  for (const attachment of attachments) {
    const filename = sanitizeFilename(attachment.filename || 'attachment');
    let content;
    if (attachment.content !== undefined) {
      content = Buffer.from(attachment.content);
    } else if (attachment.path) {
      content = await fs.readFile(attachment.path);
    } else {
      throw new Error(`Attachment "${filename}" must provide content or a file path.`);
    }

    const extension = filename.toLowerCase();
    const contentType = extension.endsWith('.pdf')
      ? 'application/pdf'
      : extension.endsWith('.xlsx')
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/octet-stream';

    messageParts.push(
      `--${boundary}`,
      `Content-Type: ${contentType}; name="${filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${filename}"`,
      '',
      encodeBase64Lines(content.toString('base64'))
    );
  }

  messageParts.push(`--${boundary}--`, '');
  const rawMessage = [
    `From: ${from}`,
    `To: ${recipient}`,
    `Subject: ${sanitizeHeader(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    messageParts.join('\r\n')
  ].join('\r\n');

  const client = new SESv2Client({
    region,
    endpoint,
    credentials: await getSesCredentials()
  });
  try {
    return await client.send(new SendEmailCommand({
      FromEmailAddress: from,
      Destination: { ToAddresses: [recipient] },
      Content: { Raw: { Data: Buffer.from(rawMessage, 'utf8') } }
    }));
  } finally {
    client.destroy();
  }
}

module.exports = sendEmail;
