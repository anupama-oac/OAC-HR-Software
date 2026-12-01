// utils/notificationService.js (Inside Leave Service)
const axios = require('axios');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 's1@e2c3r4e5t6';

function getNotificationUrl() {
  const raw = process.env.AUTH_SERVICE_URL || 'http://localhost:4001';
  const base = raw.replace(/\/api\/auth\/?$/, '').replace(/\/$/, '');
  return `${base}/api/notifications/create`;
}

function getAuthHeader(authorization) {
  if (authorization) {
    return authorization.startsWith('Bearer ') ? authorization : `Bearer ${authorization}`;
  }
  const token = jwt.sign(
    { id: 1, roleId: 1, isSuperAdmin: true, isInternal: true },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  return `Bearer ${token}`;
}

async function createNotification({ id, me, route, authorization }) {
  try {
    const response = await axios.post(
      getNotificationUrl(),
      {
        userId: id,
        message: me,
        route
      },
      {
        headers: { Authorization: getAuthHeader(authorization) }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Failed to send notification via Auth Service:', error.response?.data || error.message);
    return null;
  }
}

async function notifyEmployeesAboutLeave({ employeeIds, message, route, authorization }) {
  const results = await Promise.allSettled(employeeIds.map((id) =>
    createNotification({ id, me: message, route, authorization })
  ));
  const failedIds = results.reduce((ids, result, index) => {
    if (result.status === 'rejected') {
      ids.push(employeeIds[index]);
    }
    return ids;
  }, []);

  if (failedIds.length > 0) {
    console.error(`Leave notifications failed for employee IDs: ${failedIds.join(', ')}`);
  }

  return failedIds;
}

module.exports = { createNotification, notifyEmployeesAboutLeave };
