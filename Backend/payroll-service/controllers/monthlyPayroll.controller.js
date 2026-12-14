/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs/promises');
const MonthlyPayroll = require("../models/monthlyPayroll");
const AdvanceSalary = require("../models/advanceSalary");
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const authService = require('../utils/authService');
const sendEmail = require('../utils/emailService');

function getBackendBaseUrl() {
  const configuredUrl = process.env.BACK_END?.trim();
  if (!configuredUrl) {
    throw new Error('BACK_END must be configured with the public API URL for email links.');
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error('BACK_END must be a valid absolute HTTP(S) URL.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('BACK_END must be a valid absolute HTTP(S) URL.');
  }
  if (
    process.env.NODE_ENV === 'production' &&
    (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname))
  ) {
    throw new Error('BACK_END must be a public HTTPS URL in production.');
  }

  return configuredUrl.replace(/\/+$/, '');
}

function getPayslipTokenSecret() {
  const secret = process.env.ACCESS_TOKEN_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('ACCESS_TOKEN_SECRET or JWT_SECRET must be configured for payslip links.');
  }
  return secret;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPayrollVerificationEmailHtml({ month, senderName, fileName, recordCount, approveUrl, rejectUrl }) {
  const safeMonth = escapeHtml(month);
  const safeSender = escapeHtml(senderName || 'HR & Payroll Team');
  const safeFile = escapeHtml(fileName || 'Payroll Report.xlsx');
  const safeApproveUrl = escapeHtml(approveUrl);
  const safeRejectUrl = escapeHtml(rejectUrl);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payroll Data for ${safeMonth}</title>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; font-family:'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px; width:100%; background-color:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 4px 16px rgba(15, 41, 66, 0.08);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg, #0f2942 0%, #1e3a5f 100%); background-color:#1e3a5f; padding:28px 32px; text-align:left;">
              <p style="margin:0 0 6px 0; font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#93c5fd;">
                Onboard Aero Consultants Private Limited
              </p>
              <h1 style="margin:0; font-size:22px; font-weight:700; line-height:1.3; color:#ffffff;">
                Payroll Review &amp; Approval Request
              </h1>
              <p style="margin:8px 0 0 0; font-size:14px; color:#cbd5e1;">
                Payroll Period: <strong style="color:#ffffff;">${safeMonth}</strong>
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 32px 20px 32px;">
              <p style="margin:0 0 14px 0; font-size:15px; line-height:1.6; color:#334155;">
                Hello,
              </p>
              <p style="margin:0 0 20px 0; font-size:15px; line-height:1.6; color:#334155;">
                The monthly payroll Excel report for <strong>${safeMonth}</strong> has been prepared and attached to this email for your review.
              </p>

              <!-- Summary Details Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px; line-height:1.6;">
                      <tr>
                        <td style="padding:4px 0; color:#64748b; width:140px;">Payroll Month</td>
                        <td style="padding:4px 0; color:#0f172a; font-weight:600;">${safeMonth}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0; color:#64748b;">Submitted By</td>
                        <td style="padding:4px 0; color:#0f172a; font-weight:600;">${safeSender}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0; color:#64748b;">Employees Included</td>
                        <td style="padding:4px 0; color:#0f172a; font-weight:600;">${recordCount}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0; color:#64748b;">Attached File</td>
                        <td style="padding:4px 0; color:#1d4ed8; font-weight:600;">${safeFile}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 22px 0; font-size:14px; line-height:1.6; color:#475569;">
                After verifying the attached spreadsheet, please choose one of the actions below to complete the payroll review:
              </p>

              <!-- Action Buttons -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 12px auto;">
                <tr>
                  <td align="center" style="padding:0 8px 10px 8px;">
                    <a href="${safeApproveUrl}"
                       style="display:inline-block; padding:12px 28px; font-size:15px; font-weight:600; color:#ffffff; background-color:#16a34a; text-decoration:none; border-radius:8px; border:1px solid #15803d;">
                      &#10003;&nbsp; Approve Payroll
                    </a>
                  </td>
                  <td align="center" style="padding:0 8px 10px 8px;">
                    <a href="${safeRejectUrl}"
                       style="display:inline-block; padding:12px 28px; font-size:15px; font-weight:600; color:#ffffff; background-color:#dc2626; text-decoration:none; border-radius:8px; border:1px solid #b91c1c;">
                      &#10005;&nbsp; Reject Payroll
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc; border-top:1px solid #e2e8f0; padding:16px 32px; text-align:center;">
              <p style="margin:0; font-size:12px; line-height:1.5; color:#64748b;">
                This is an automated payroll verification notification from <strong>AeroHR</strong> (OAC HR Software). Please review the attachment carefully before taking action.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

function buildPayrollDecisionPageHtml({ variant, badgeText, heading, message, month, count, note }) {
  const palette = {
    approved: { accent: '#16a34a', bg: '#dcfce7', border: '#86efac', icon: '&#10003;' },
    rejected: { accent: '#dc2626', bg: '#fee2e2', border: '#fca5a5', icon: '&#10005;' },
    info: { accent: '#2563eb', bg: '#dbeafe', border: '#93c5fd', icon: '&#8505;' },
    warning: { accent: '#d97706', bg: '#fef3c7', border: '#fcd34d', icon: '&#9888;' }
  }[variant] || { accent: '#2563eb', bg: '#dbeafe', border: '#93c5fd', icon: '&#8505;' };

  const safeBadge = escapeHtml(badgeText);
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const safeMonth = month ? escapeHtml(month) : '';
  const safeNote = note ? escapeHtml(note) : '';
  const timestamp = escapeHtml(new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }));

  const metaRows = [];
  if (safeMonth) {
    metaRows.push(`<tr><td style="padding:6px 0; color:#64748b; width:140px;">Payroll Period</td><td style="padding:6px 0; color:#0f172a; font-weight:600;">${safeMonth}</td></tr>`);
  }
  if (typeof count === 'number' && count > 0) {
    metaRows.push(`<tr><td style="padding:6px 0; color:#64748b;">Records Updated</td><td style="padding:6px 0; color:#0f172a; font-weight:600;">${count}</td></tr>`);
  }
  metaRows.push(`<tr><td style="padding:6px 0; color:#64748b;">Processed At</td><td style="padding:6px 0; color:#0f172a; font-weight:600;">${timestamp}</td></tr>`);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading} — AeroHR</title>
</head>
<body style="margin:0; padding:24px 16px; min-height:100vh; box-sizing:border-box; background-color:#f1f5f9; font-family:'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1e293b; display:flex; align-items:center; justify-content:center;">
  <div style="max-width:540px; width:100%; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 12px 32px rgba(15, 41, 66, 0.10);">
    <div style="background:linear-gradient(135deg, #0f2942 0%, #1e3a5f 100%); background-color:#1e3a5f; padding:22px 28px;">
      <p style="margin:0 0 4px 0; font-size:11px; font-weight:700; letter-spacing:1.3px; text-transform:uppercase; color:#93c5fd;">
        Onboard Aero Consultants Private Limited
      </p>
      <p style="margin:0; font-size:15px; font-weight:600; color:#ffffff;">
        AeroHR Payroll Verification
      </p>
    </div>

    <div style="padding:32px 28px 26px 28px; text-align:center;">
      <div style="width:64px; height:64px; margin:0 auto 16px auto; border-radius:50%; background-color:${palette.bg}; border:2px solid ${palette.border}; color:${palette.accent}; font-size:30px; font-weight:700; line-height:60px;">
        ${palette.icon}
      </div>

      <span style="display:inline-block; padding:4px 12px; border-radius:999px; background-color:${palette.bg}; color:${palette.accent}; border:1px solid ${palette.border}; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; margin-bottom:12px;">
        ${safeBadge}
      </span>

      <h1 style="margin:0 0 10px 0; font-size:22px; font-weight:700; color:#0f172a; line-height:1.3;">
        ${safeHeading}
      </h1>

      <p style="margin:0 0 22px 0; font-size:14px; line-height:1.6; color:#475569;">
        ${safeMessage}
      </p>

      <table style="width:100%; border-collapse:collapse; background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; text-align:left; font-size:13px; margin-bottom:${safeNote ? '16px' : '8px'};">
        <tbody>
          <tr>
            <td style="padding:14px 18px;">
              <table style="width:100%; border-collapse:collapse;">
                ${metaRows.join('')}
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      ${safeNote ? `
      <div style="padding:10px 14px; border-radius:8px; background-color:#fffbeb; border:1px solid #fde68a; color:#92400e; font-size:12px; line-height:1.5; text-align:left;">
        ${safeNote}
      </div>` : ''}
    </div>

    <div style="background-color:#f8fafc; border-top:1px solid #e2e8f0; padding:14px 24px; text-align:center;">
      <p style="margin:0; font-size:12px; color:#64748b;">
        You may safely close this browser tab.
      </p>
    </div>
  </div>
</body>
</html>`.trim();
}

exports.savePayroll = async (req, res) => {
  const data = req.body.payrolls;
  try {
    const results = []; 
    for (const element of data) {
      const {
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, leaveDays, daysInMonth, leaveEncashment, leaveEncashmentAmount,
      } = element;

      // Save the payroll
      const monthlyPayroll = await MonthlyPayroll.create({
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt: new Date(), leaveDays, daysInMonth, leaveEncashment, leaveEncashmentAmount,
      });

      results.push(monthlyPayroll);
    }

    res.status(200).send({ message: "Payrolls saved successfully", payrolls: results });
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.findPayroll = async (req, res) => {
   try {
    if (!req.query.search || req.query.search === 'undefined') {
      // Return unique payedFor values (panel headers)
      const months = await MonthlyPayroll.findAll({
        attributes: [
          [sequelize.fn('DISTINCT', sequelize.col('payedFor')), 'payedFor']
        ],
        where: { status: 'Locked' },
        order: [[sequelize.col('payedFor'), 'DESC']]
      });

      let monthList = months.map(m => m.payedFor);

      monthList.sort((a, b) => {
        const parseDate = (val) => new Date(val);
        return parseDate(b) - parseDate(a);
      });
      return res.json(monthList);
    }

    const payedFor = req.query.search;

    const monthlyPayroll = await MonthlyPayroll.findAll({
      where: { payedFor },
      order: [['id', 'DESC']]
    });

    const users = await authService.getAllActiveUsers(req.headers.authorization);
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = userMap[data.userId] || { name: 'Unknown', empNo: '' };
      return data;
    });

    res.json(enriched);

  } catch (error) {
    console.error(error);
    res.status(500).send(error.message);
  }
}


exports.findPayrollByUser = async (req, res) => {
  let whereClause = { status: 'Locked', userId: req.params.id };
  let limit;
  let offset;
  if (req.query.search !== 'undefined' && req.query.search) {
    const searchTerm = req.query.search.replace(/\s+/g, '').trim().toLowerCase();
    whereClause = {
      [Op.and]: [
        {
          [Op.or]: [
            sequelize.where(
              sequelize.fn('LOWER', sequelize.fn('REPLACE', sequelize.col('payedFor'), ' ', '')),
              {
                [Op.like]: `%${searchTerm}%`
              }
            )
          ]
        },
        { status: 'Locked', userId: req.params.id },
      ]
    };
  }

  if (req.query.pageSize && req.query.page && req.query.pageSize !== 'undefined' && req.query.page !== 'undefined') {
    limit = parseInt(req.query.pageSize, 10);
    offset = (parseInt(req.query.page, 10) - 1) * limit;
  }

  try {
    const monthlyPayroll = await MonthlyPayroll.findAll({ 
      where: whereClause, limit: limit, offset: offset,
      order: [['id', 'DESC']]
    });
    const totalCount = await MonthlyPayroll.count({where: whereClause});
    const user = await authService.getUserById(req.params.id, req.headers.authorization);

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = user || { name: 'Unknown', empNo: '' };
      return data;
    });

    if (req.query.page != 'undefined' && req.query.pageSize != 'undefined') {
      const response = {
        count: totalCount,
        items: enriched,
      };

      res.json(response);
    } else {
      res.json(enriched);
    }
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.getPayrollByPayedFor = async (req, res) => {
  try {
    const { payedFor } = req.query;
    
    const monthlyPayroll = await MonthlyPayroll.findAll({ 
      where: { payedFor: payedFor },
      order: [['id', 'ASC']]
    });

    const users = await authService.getAllActiveUsers(req.headers.authorization);
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = userMap[data.userId] || { name: 'Unknown', empNo: '' };
      return data;
    });

    return res.status(200).json(enriched);
  
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.updatePayroll = async (req, res) => {
 const data = req.body.payrolls;

  // Validate input data
  if (!Array.isArray(data) || data.length === 0) {
    return res.send("Invalid payroll data provided." );
  }

  // Start a transaction
  const transaction = await sequelize.transaction();

  try {
    for (const payroll of data) {
      const {
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt, leaveDays, status = 'Added', leaveEncashment, leaveEncashmentAmount
      } = payroll;

      if (!userId || !payedFor) {
        throw new Error("Missing required fields: userId and payedFor are mandatory.");
      }

      const existingPayroll = await MonthlyPayroll.findOne({
        where: { userId, payedFor },
        transaction,
      });

      if (existingPayroll) {
        await existingPayroll.update(
          {
            basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
            advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedAt, leaveDays, status, leaveEncashment, leaveEncashmentAmount
          },
          { transaction }
        );
      } else {
        // Create new payroll record
        await MonthlyPayroll.create(
          {
            userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
            advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt, leaveDays, status, leaveEncashment, leaveEncashmentAmount
          },
          { transaction }
        );
      }
    }

    // Commit transaction
    await transaction.commit();
    return res.status(200).json({ message: "Payrolls updated successfully." });
  } catch (error) {
    // Rollback transaction in case of error
    if (transaction) await transaction.rollback();
    return res.send(error.message);
  }
}

exports.findPayrollById = async (req, res) => {
  try {
    const monthlyPayroll = await MonthlyPayroll.findByPk(req.params.id);
    if (!monthlyPayroll) {
      return res.status(404).json({ message: 'Payroll not found' });
    }
    const data = monthlyPayroll.toJSON ? monthlyPayroll.toJSON() : monthlyPayroll;
    const user = await authService.getUserById(data.userId, req.headers.authorization);
    data.user = user || { name: 'Unknown', empNo: '' };
    return res.status(200).json(data);
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.updateStatus = async(req,res)=>{
const { payrollData, status } = req.body;
  const successEmails = [];
  const failedEmails = [];
  if (!Array.isArray(payrollData) || payrollData.length === 0) {
    return res.status(400).send("Invalid or missing payrollData.");
  }

  if (!status) {
    return res.status(400).send("Status is required.");
  }

  try {
    await sequelize.transaction(async (transaction) => {
      for (const element of payrollData) {
        let mp;
        let user;
        try {
          // Lock leaves for December if needed
          const payedForDate = new Date(element.payedFor);
          const payrollYear = payedForDate.getFullYear();
          if (element.payedFor.startsWith("December")) {
            await Leave.update(
              { status: 'Locked' },
              {
                where: {
                  startDate: {
                    [Op.gte]: new Date(payrollYear, 0, 1),
                    [Op.lt]: new Date(payrollYear + 1, 0, 1),
                  },
                },
                transaction
              }
            );
          }

          const advanceSalary = await AdvanceSalary.findOne({ where: { userId: element.userId, status: true } });
          if (advanceSalary) {
            advanceSalary.completed += 1;
            if (advanceSalary.duration === advanceSalary.completed) {
              advanceSalary.status = false;
              advanceSalary.completedDate = new Date();
              advanceSalary.closeNote = 'Advance Payment is completed successfully';
            }
            await advanceSalary.save({ transaction });
          }

          // Fetch payroll
          mp = await MonthlyPayroll.findByPk(element.id, { transaction });

          if (!mp) throw new Error(`Payroll entry with ID ${element.id} not found.`);

          user = await authService.getUserById(mp.userId, req.headers.authorization);
          if (!user) {
            throw new Error(`Could not find user ${mp.userId} in Auth Service.`);
          }

          // Update payroll status
          mp.status = status;
          await mp.save({ transaction });
          
          // Generate the payslip PDF for attachment
          try {
            const payslipUser = {
              ...user,
              userpersonal: [].concat(user.userPersonal || []),
              useraccount: user.userAccount,
              statutoryinfo: user.statutoryInfo
            };
            const payslipHtml = generatePayslipHTML({ ...mp.toJSON(), user: payslipUser });
            const pdfBuffer = await generatePDF(payslipHtml);
            await sendPayrollEmail(user.email, `Payslip for - ${mp.payedFor}`, mp.payedFor, user.name, pdfBuffer);
            
            // Update isSent status and email status
            mp.isSent = true;
            mp.emailStatus = 'Success';
            await mp.save({ transaction });
            
            successEmails.push({
              payrollId: element.id,
              email: user.email,
              name: user.name,
              status: 'Success'
            });
          } catch (err) {
            console.error(`Email failed for ${user?.email || `payroll ${element.id}`}:`, err.message);
            // Update email status to Failed
            if (mp) {
              mp.emailStatus = 'Failed';
              mp.emailError = err.message;
              await mp.save({ transaction });
            }
            
            failedEmails.push({
              payrollId: element.id,
              email: user?.email || 'Unknown',
              name: user?.name || 'Unknown',
              status: 'Failed',
              error: `Email failed: ${err.message}`
            });
          }

        } catch (err) {
          console.error(`Error processing payroll for ID ${element.id}:`, err.message);
          failedEmails.push({
            payrollId: element.id,
            email: mp?.user?.email || 'Unknown',
            name: mp?.user?.name || 'Unknown',
            error: err.message
          });
        }
      } // end for
    }); // end transaction

    // Send response
    res.status(200).json({
      message: "Payroll processing completed",
      successCount: successEmails.length,
      failureCount: failedEmails.length,
      success: successEmails,
      failed: failedEmails,
      totalTransactions: payrollData.length
    });

  } catch (error) {
    console.error("Payroll processing transaction failed:", error.message);
    res.status(500).json({
      message: "Payroll processing failed",
      error: error.message
    });
  }
}

let pdf;
try {
  pdf = require('html-pdf');
} catch (e) {
  // html-pdf optional
}

async function generatePDF(html) {
  if (!pdf) {
    try {
      pdf = require('html-pdf');
    } catch (e) {
      throw new Error('PDF generator html-pdf is not installed.');
    }
  }
  return new Promise((resolve, reject) => {
    pdf.create(html, { format: 'A4' }).toBuffer((err, buffer) => {
      if (err) reject(err);
      else resolve(buffer);
    });
  });
}
async function sendPayrollEmail(to, subject, payedFor, name, pdfBuffer) {
  const safeName = escapeHtml(name || 'Team Member');
  const safePeriod = escapeHtml(payedFor || '');
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payslip for ${safePeriod}</title>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; font-family:'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="580" cellspacing="0" cellpadding="0" border="0" style="max-width:580px; width:100%; background-color:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg, #0f2942 0%, #1e3a5f 100%); background-color:#1e3a5f; padding:26px 32px;">
              <p style="margin:0 0 6px 0; font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#93c5fd;">
                Onboard Aero Consultants Private Limited
              </p>
              <h1 style="margin:0; font-size:21px; font-weight:700; color:#ffffff;">
                Monthly Payslip Available
              </h1>
              <p style="margin:6px 0 0 0; font-size:13px; color:#cbd5e1;">
                Pay Period: <strong style="color:#ffffff;">${safePeriod}</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 14px 0; font-size:15px; line-height:1.6; color:#334155;">
                Dear <strong>${safeName}</strong>,
              </p>
              <p style="margin:0 0 18px 0; font-size:15px; line-height:1.6; color:#334155;">
                Your payslip for the month of <strong>${safePeriod}</strong> has been generated and attached as a PDF to this email.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:20px;">
                <tr>
                  <td style="padding:14px 18px; font-size:13px; color:#475569; line-height:1.6;">
                    <strong style="color:#0f172a;">Attachment:</strong> PaySlip_${safePeriod}_${safeName}.pdf<br/>
                    You can also view and download past payslips anytime from the <strong>AeroHR</strong> Payroll portal.
                  </td>
                </tr>
              </table>
              <p style="margin:0; font-size:14px; line-height:1.6; color:#475569;">
                Best regards,<br/>
                <strong style="color:#0f172a;">HR &amp; Payroll Team</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc; border-top:1px solid #e2e8f0; padding:14px 28px; text-align:center;">
              <p style="margin:0; font-size:12px; color:#64748b;">
                This is an automated payslip notification from <strong>AeroHR</strong> (OAC HR Software).
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
  const text = [
    `Dear ${name},`,
    '',
    `Your payslip for the month of ${payedFor} is now available.`,
    '',
    'Your payslip PDF is attached to this email.',
    '',
    'Regards,',
    'HR & Payroll Team'
  ].join('\n');

  const emailSubject = subject;
  try {
    await sendEmail({
      to,
      subject: emailSubject,
      html,
      text,
      attachments: [{
        filename: `Payslip_${payedFor}_${name || 'Employee'}.pdf`,
        content: pdfBuffer
      }]
    });
  } catch (emailError) {
    console.error('Email sending failed:', emailError);
    console.error('Error details:', JSON.stringify(emailError, null, 2));
    throw new Error(`Email failed: ${emailError.message}`);
  }
}


exports.sendEmailReport = async (req, res) => {
  const uploadedFilePath = req.file?.path;
  let transaction;

  try {
    const { email, month, payrollData } = req.body;
    if (!uploadedFilePath || !email || !month || !payrollData) {
      return res.status(400).json({ message: 'Email, month, payroll data, and the Excel attachment are required.' });
    }

    const payroll = JSON.parse(payrollData);
    if (!Array.isArray(payroll) || payroll.length === 0) {
      return res.status(400).json({ message: 'Payroll data must contain at least one record.' });
    }
    if (payroll.some(item => !item?.id)) {
      return res.status(400).json({ message: 'A payroll record is missing its ID.' });
    }
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authenticated user information is missing.' });
    }

    const sender = await authService.getUserById(req.user.id, req.headers.authorization);
    if (!sender) {
      return res.status(404).json({ message: 'Could not find the user sending this verification request.' });
    }

    const roleName = sender.role?.roleName?.toUpperCase() || '';
    const designationName = sender.userPosition?.designation?.designationName?.toUpperCase() || '';
    const isSuperOrHr =
      roleName === 'SUPER ADMINISTRATOR' ||
      roleName === 'HR ADMINISTRATOR' ||
      designationName === 'HR & ADMINISTRATION MANAGER';
    if (!isSuperOrHr && !sender.userPosition?.designationId) {
      return res.status(400).json({ message: `Designation of the sender ${sender.name} is not added.` });
    }

    const backendBaseUrl = getBackendBaseUrl();
    transaction = await sequelize.transaction();
    for (const item of payroll) {
      const record = await MonthlyPayroll.findByPk(item.id, { transaction });
      if (!record) {
        const error = new Error(`Payroll record ${item.id} was not found.`);
        error.statusCode = 404;
        throw error;
      }
      record.status = 'SendforApproval';
      await record.save({ transaction });
    }

    const approvalQuery = `month=${encodeURIComponent(month)}&id=${encodeURIComponent(req.user.id)}`;
    const approveUrl = `${backendBaseUrl}/monthlypayroll/approve?${approvalQuery}`;
    const rejectUrl = `${backendBaseUrl}/monthlypayroll/reject?${approvalQuery}`;
    const html = buildPayrollVerificationEmailHtml({
      month,
      senderName: sender.name,
      fileName: req.file.originalname,
      recordCount: payroll.length,
      approveUrl,
      rejectUrl
    });
    const text = [
      'Please find the attached payroll Excel file for your review.',
      '',
      'Approve payroll:',
      approveUrl,
      '',
      'Reject payroll:',
      rejectUrl
    ].join('\n');
    await sendEmail({
      to: email,
      subject: `Payroll Data for ${month}`,
      html,
      text,
      attachments: [{ filename: req.file.originalname, path: uploadedFilePath }]
    });

    await transaction.commit();
    return res.json({ message: 'Email sent successfully!' });
  } catch (error) {
    console.error('Payroll verification email failed:', error);
    if (transaction && !transaction.finished) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Failed to roll back payroll verification status changes:', rollbackError);
      }
    }
    return res.status(error.statusCode || 500).json({
      message: error.message || 'Failed to send payroll verification email.'
    });
  } finally {
    if (uploadedFilePath) {
      try {
        await fs.unlink(uploadedFilePath);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.error('Failed to remove payroll email attachment:', cleanupError);
        }
      }
    }
  }
}

async function handlePayrollDecision(req, res, isApproval) {
  try {
    const { month, id } = req.query;
    const periodLabel = month || 'selected month';

    if (!id) {
      return res.status(400).send(buildPayrollDecisionPageHtml({
        variant: 'warning',
        badgeText: 'Invalid Request',
        heading: 'Approver Information Missing',
        message: 'Approver ID is required to process this payroll verification request.',
        month: periodLabel
      }));
    }

    const payrolls = await MonthlyPayroll.findAll({ where: { payedFor: month, status: 'SendforApproval' } });
    if (payrolls.length === 0) {
      return res.status(200).send(buildPayrollDecisionPageHtml({
        variant: 'info',
        badgeText: 'Already Processed',
        heading: `Payroll for ${periodLabel} Already Processed`,
        message: 'This payroll verification request has already been approved, rejected, or locked.',
        month: periodLabel
      }));
    }

    const nextStatus = isApproval ? 'Approved' : 'Rejected';
    const actionWord = isApproval ? 'approved' : 'rejected';
    await Promise.all(payrolls.map(async (payroll) => {
      payroll.status = nextStatus;
      await payroll.save();
    }));

    const me = `Payroll for ${periodLabel} is ${actionWord}`;
    const route = `/login/payroll/month-end`;
    let warningNote = '';

    try {
      await authService.createNotification({ id, me, route });
    } catch (notificationError) {
      console.error(`Payroll was ${actionWord}, but its notification could not be created:`, notificationError);
      warningNote = 'Payroll status was updated, though the in-app notification could not be delivered.';
    }

    return res.status(200).send(buildPayrollDecisionPageHtml({
      variant: isApproval ? 'approved' : 'rejected',
      badgeText: isApproval ? 'Approved' : 'Rejected',
      heading: isApproval ? `Payroll for ${periodLabel} Approved` : `Payroll for ${periodLabel} Rejected`,
      message: isApproval
        ? `The monthly payroll for ${periodLabel} has been approved and the HR & Payroll team has been notified.`
        : `The monthly payroll for ${periodLabel} has been marked as rejected and sent back to the HR & Payroll team for revision.`,
      month: periodLabel,
      count: payrolls.length,
      note: warningNote
    }));
  } catch (error) {
    return res.status(500).send(buildPayrollDecisionPageHtml({
      variant: 'warning',
      badgeText: 'Error',
      heading: 'Unable to Process Payroll Decision',
      message: error.message || 'An unexpected error occurred while updating the payroll status.'
    }));
  }
}

exports.approvePayroll = async (req, res) => handlePayrollDecision(req, res, true);

exports.rejectPayroll = async (req, res) => handlePayrollDecision(req, res, false);

exports.getYtdReport = async(req,res)=>{
  try {
    const { fromDate, toDate } = req.query;

    if (!fromDate || !toDate) {
      const monthlyPayroll = await MonthlyPayroll.findAll({
        include: [{ model: User, attributes: ['name'] }]
      });
      return res.send(monthlyPayroll);
    }

    const parsedFromDate = new Date(fromDate);
    const parsedToDate = new Date(toDate);

    const monthlyPayroll = await MonthlyPayroll.findAll({
      where: {
        payedAt: {
          [Op.gte]: parsedFromDate, // Use Op instead of sequelize.Op
          [Op.lte]: parsedToDate,
        }
      },
      include: [{ model: User, attributes: ['name'] }] // Include related User model
    });
    res.send(monthlyPayroll);

  } catch (error) {
    res.send(error.message);
  }
}

exports.downloadPayslip = async(req,res)=>{
try {
    const token = req.params.token;
    const jwt = require('jsonwebtoken');
    const payload = jwt.verify(token, getPayslipTokenSecret());
    const month = payload.payedFor;
    if (!payload.id || !month) {
      return res.status(400).send('Invalid token: missing payroll details.');
    }

    const user = await authService.getUserById(payload.id);
    if (!user) {
      return res.status(404).send('Employee associated with this payslip was not found.');
    }

    const payroll = await MonthlyPayroll.findOne({
      where: { userId: user.id, payedFor: month, status: 'Locked' }
    });

    if (!payroll) {
      return res.status(404).send("No approved payroll found");
    }

    payroll.user = {
      ...user,
      userpersonal: user.userPersonal ? [user.userPersonal] : [],
      useraccount: user.userAccount,
      statutoryinfo: user.statutoryInfo
    };

    // Generate PDF
    const payslipHTML = generatePayslipHTML(payroll);
    const pdfBuffer = await generatePDF(payslipHTML);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="PaySlip_${payroll.payedFor}_${payroll.user.name}.pdf"`,
      "Content-Length": pdfBuffer.length
    });

    res.end(pdfBuffer);

  } catch (error) {
    console.error("Error generating payslip PDF:", error);
    const statusCode = ['JsonWebTokenError', 'TokenExpiredError'].includes(error.name) ? 401 : 500;
    return res.status(statusCode).send(
      statusCode === 401 ? 'Invalid or expired payslip link.' : 'Error generating payslip.'
    );
  }
}


function formatCurrency(value) {
  const num = Number(value) || 0;
  return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatPayslipDate(value) {
  if (!value) return '-';
  const dt = new Date(value);
  if (isNaN(dt.getTime())) return escapeHtml(value);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function amountToWords(amount) {
  const num = Number(amount);
  if (isNaN(num) || num < 0) return 'Zero';
  if (num === 0) return 'Zero';

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n) => {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 ? ` ${ones[n % 10]}` : '');
  };

  const threeDigits = (n) => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return [h ? `${ones[h]} Hundred` : '', rem ? twoDigits(rem) : ''].filter(Boolean).join(' ');
  };

  const [intStr, decStr] = num.toFixed(2).split('.');
  let n = parseInt(intStr, 10);
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));

  const paise = parseInt(decStr, 10);
  const mainWords = parts.join(' ').trim() || 'Zero';
  return paise > 0 ? `${mainWords} and ${twoDigits(paise)} Paise` : mainWords;
}

// Helper function to generate payslip HTML
function generatePayslipHTML(mp) {
  const toNumber = (value) => Number(value) || 0;

  const calculateTotalEarnings = (payroll) =>
    toNumber(payroll.basic) +
    toNumber(payroll.hra) +
    toNumber(payroll.specialAllowance) +
    toNumber(payroll.conveyanceAllowance) +
    toNumber(payroll.lta) +
    toNumber(payroll.ot) +
    toNumber(payroll.incentive) +
    toNumber(payroll.payOut) +
    toNumber(payroll.leaveEncashmentAmount);

  const calculateTotalDeductions = (payroll) =>
    toNumber(payroll.pfDeduction) +
    toNumber(payroll.tds) +
    toNumber(payroll.advanceAmount) +
    toNumber(payroll.leaveDeduction) +
    toNumber(payroll.esi) +
    toNumber(payroll.incentiveDeduction);

  const u = mp.user || {};
  const personal = u.userPersonal || (Array.isArray(u.userpersonal) ? u.userpersonal[0] : u.userpersonal) || {};
  const account = u.userAccount || u.useraccount || {};
  const statutory = u.statutoryInfo || u.statutoryinfo || {};
  const position = u.userPosition || u.userposition || {};

  const workingDays = Math.max(0, toNumber(mp.daysInMonth) - toNumber(mp.leaveDays));
  const totalEarnings = calculateTotalEarnings(mp);
  const totalDeductions = calculateTotalDeductions(mp);
  const netPay = mp.toPay !== undefined && mp.toPay !== null ? toNumber(mp.toPay) : (totalEarnings - totalDeductions);
  const payedForStr = String(mp.payedFor || '');
  const payedForWithoutYear = payedForStr.replace(/\s*\d{4}$/, '').trim();
  const showEarnedLeave = payedForWithoutYear === 'January' || payedForWithoutYear === 'December' || toNumber(mp.leaveEncashment) > 0 || toNumber(mp.leaveEncashmentAmount) > 0;

  const val = (v) => (v !== undefined && v !== null && String(v).trim() !== '' ? escapeHtml(v) : '-');
  const designationName = position?.designation?.designationName || u?.role?.roleName || '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 18px;
      font-family: Arial, Helvetica, sans-serif;
      color: #1e293b;
      background-color: #ffffff;
      font-size: 11px;
      line-height: 1.45;
    }
    .payslip-sheet {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-top: 5px solid #1e3a5f;
      border-radius: 6px;
      overflow: hidden;
      background-color: #ffffff;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 1px solid #e2e8f0;
      background-color: #f8fafc;
    }
    .header-table td {
      padding: 14px 18px;
      vertical-align: middle;
    }
    .logo-img {
      max-width: 135px;
      height: auto;
      display: block;
    }
    .company-name {
      margin: 0 0 4px 0;
      font-size: 15px;
      font-weight: 700;
      color: #0f2942;
      letter-spacing: 0.3px;
    }
    .company-address {
      margin: 0;
      font-size: 10px;
      color: #475569;
    }
    .title-banner {
      background-color: #1e3a5f;
      color: #ffffff;
      padding: 8px 18px;
      font-size: 12px;
      font-weight: 700;
      text-align: center;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    .content-pad {
      padding: 14px 18px 18px 18px;
    }
    .info-table, .ed-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    .info-table td {
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      font-size: 10.5px;
      width: 50%;
    }
    .info-table tr:nth-child(even) td {
      background-color: #f8fafc;
    }
    .lbl {
      color: #64748b;
      display: inline-block;
      width: 118px;
      font-weight: 600;
    }
    .val {
      color: #0f172a;
      font-weight: 700;
    }
    .section-heading {
      margin: 4px 0 8px 0;
      font-size: 11.5px;
      font-weight: 700;
      color: #1e3a5f;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-left: 3px solid #2563eb;
      padding-left: 8px;
    }
    .ed-table th {
      background-color: #1e3a5f;
      color: #ffffff;
      padding: 7px 10px;
      font-size: 10.5px;
      font-weight: 700;
      border: 1px solid #1e3a5f;
      text-align: left;
    }
    .ed-table th.amt, .ed-table td.amt {
      text-align: right;
      width: 18%;
    }
    .ed-table td {
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      font-size: 10.5px;
      color: #334155;
    }
    .ed-table tbody tr:nth-child(even) td {
      background-color: #f8fafc;
    }
    .ed-table td.amt {
      font-weight: 700;
      color: #0f172a;
    }
    .totals-row td {
      background-color: #eff6ff !important;
      font-weight: 700;
      color: #0f2942 !important;
      border-top: 2px solid #1e3a5f;
    }
    .net-pay-box {
      border: 1px solid #bfdbfe;
      background-color: #eff6ff;
      border-radius: 6px;
      padding: 12px 16px;
      text-align: center;
      margin-bottom: 12px;
    }
    .net-pay-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #475569;
      margin: 0 0 3px 0;
      font-weight: 700;
    }
    .net-pay-amount {
      font-size: 17px;
      font-weight: 700;
      color: #0f2942;
      margin: 0 0 3px 0;
    }
    .net-pay-words {
      font-size: 10px;
      color: #334155;
      margin: 0;
      font-style: italic;
    }
    .footer-note {
      text-align: center;
      font-size: 9.5px;
      color: #64748b;
      margin: 0;
      padding-top: 6px;
      border-top: 1px solid #e2e8f0;
    }
  </style>
</head>
<body>
  <div class="payslip-sheet">
    <table class="header-table">
      <tr>
        <td style="width: 155px;">
          <img class="logo-img" src="https://approval-management-data-s3.s3.ap-south-1.amazonaws.com/images/OAC-+LOGO+edited.jpg" alt="OAC Logo" />
        </td>
        <td style="text-align: right;">
          <h2 class="company-name">ONBOARD AERO CONSULTANTS PRIVATE LIMITED</h2>
          <p class="company-address">BUILDING NO.48/768-C-2, SHREE LATHA BUILDING, EROOR, THRIPUNITHURA, ERNAKULAM, KL - 682306</p>
        </td>
      </tr>
    </table>

    <div class="title-banner">Payslip for the month of ${val(mp.payedFor)}</div>

    <div class="content-pad">
      <table class="info-table">
        <tr>
          <td><span class="lbl">Employee Name</span><span class="val">: ${val(u.name)}</span></td>
          <td><span class="lbl">Employee No</span><span class="val">: ${val(u.empNo)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Joining Date</span><span class="val">: ${formatPayslipDate(personal.dateOfJoining)}</span></td>
          <td><span class="lbl">Bank Name</span><span class="val">: ${val(account.bankName)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Designation</span><span class="val">: ${val(designationName)}</span></td>
          <td><span class="lbl">Bank Account No</span><span class="val">: ${val(account.accountNo)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Department</span><span class="val">: ${val(position.department)}</span></td>
          <td><span class="lbl">PAN Number</span><span class="val">: ${val(statutory.panNumber)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Location</span><span class="val">: ${val(position.location)}</span></td>
          <td><span class="lbl">PF No</span><span class="val">: ${val(statutory.pfNumber)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Effective Work Days</span><span class="val">: ${workingDays}</span></td>
          <td><span class="lbl">PF UAN</span><span class="val">: ${val(statutory.uanNumber)}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">LOP Days</span><span class="val">: ${formatCurrency(mp.leaveDays)}</span></td>
          <td>${showEarnedLeave ? `<span class="lbl">Earned Leave</span><span class="val">: ${formatCurrency(mp.leaveEncashment)}</span>` : '<span class="lbl">Pay Date</span><span class="val">: ' + formatPayslipDate(mp.payedAt || new Date()) + '</span>'}</td>
        </tr>
      </table>

      <div class="section-heading">Earnings &amp; Deductions Breakdown</div>

      <table class="ed-table">
        <thead>
          <tr>
            <th style="width: 32%;">Earnings</th>
            <th class="amt">Amount (INR)</th>
            <th style="width: 32%;">Deductions</th>
            <th class="amt">Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Basic</td>
            <td class="amt">${formatCurrency(mp.basic)}</td>
            <td>Provident Fund (PF)</td>
            <td class="amt">${formatCurrency(mp.pfDeduction)}</td>
          </tr>
          <tr>
            <td>HRA</td>
            <td class="amt">${formatCurrency(mp.hra)}</td>
            <td>ESI</td>
            <td class="amt">${formatCurrency(mp.esi)}</td>
          </tr>
          <tr>
            <td>Special Allowance</td>
            <td class="amt">${formatCurrency(mp.specialAllowance)}</td>
            <td>Professional Tax</td>
            <td class="amt">${formatCurrency(mp.incentiveDeduction)}</td>
          </tr>
          <tr>
            <td>Conveyance Allowance</td>
            <td class="amt">${formatCurrency(mp.conveyanceAllowance)}</td>
            <td>TDS</td>
            <td class="amt">${formatCurrency(mp.tds)}</td>
          </tr>
          <tr>
            <td>Travel Allowance (LTA)</td>
            <td class="amt">${formatCurrency(mp.lta)}</td>
            <td>LOP Deduction</td>
            <td class="amt">${formatCurrency(mp.leaveDeduction)}</td>
          </tr>
          <tr>
            <td>Over Time</td>
            <td class="amt">${formatCurrency(mp.ot)}</td>
            <td>Salary Advance</td>
            <td class="amt">${formatCurrency(mp.advanceAmount)}</td>
          </tr>
          <tr>
            <td>Pay Out</td>
            <td class="amt">${formatCurrency(mp.payOut)}</td>
            <td></td>
            <td class="amt"></td>
          </tr>
          <tr>
            <td>Incentive</td>
            <td class="amt">${formatCurrency(mp.incentive)}</td>
            <td></td>
            <td class="amt"></td>
          </tr>
          ${showEarnedLeave ? `
          <tr>
            <td>Earned Leave Encashment</td>
            <td class="amt">${formatCurrency(mp.leaveEncashmentAmount)}</td>
            <td></td>
            <td class="amt"></td>
          </tr>` : ''}
          <tr class="totals-row">
            <td>Total Earnings</td>
            <td class="amt">INR ${formatCurrency(totalEarnings)}</td>
            <td>Total Deductions</td>
            <td class="amt">INR ${formatCurrency(totalDeductions)}</td>
          </tr>
        </tbody>
      </table>

      <div class="net-pay-box">
        <p class="net-pay-label">Net Pay for the Month (Total Earnings - Total Deductions)</p>
        <p class="net-pay-amount">INR ${formatCurrency(netPay)}</p>
        <p class="net-pay-words">(Rupees ${escapeHtml(amountToWords(netPay))} Only)</p>
      </div>

      <p class="footer-note">This is a system-generated payslip and does not require a physical signature.</p>
    </div>
  </div>
</body>
</html>
`.trim();
}