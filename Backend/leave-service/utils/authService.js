const axios = require('axios');
const jwt = require('jsonwebtoken');

const AUTH_SERVICE_URL =
  process.env.AUTH_SERVICE_URL || 'http://localhost:4000/api/auth';
const JWT_SECRET = process.env.JWT_SECRET || 's1@e2c3r4e5t6';

function getAuthHeaders() {
  const token = jwt.sign(
    { id: 1, roleId: 1, isSuperAdmin: true, isInternal: true },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  return { Authorization: `Bearer ${token}` };
}

const authService = {
  /**
   * Fetch all active users
   */
  async getAllActiveUsers() {
    try {
      const response = await axios.get(`${AUTH_SERVICE_URL}/find`, {
        headers: getAuthHeaders()
      });

      if (response.data?.items) {
        return response.data.items;
      }

      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error(
        'Error connecting to Auth Service find API:',
        error.message
      );
      return [];
    }
  },

  async getConfirmedEmployees(authorization) {
    const headers = authorization
      ? { Authorization: authorization }
      : getAuthHeaders();
    const response = await axios.get(`${AUTH_SERVICE_URL}/user/confirmed`, {
      headers
    });

    if (!Array.isArray(response.data)) {
      throw new Error('Auth Service returned an invalid confirmed employee list.');
    }

    return response.data;
  },

  /**
   * Get all HR Admin / Super Admin users
   */
  async getHRAdminUsers() {
    try {
      const users = await this.getAllActiveUsers();
      const isHrOrAdmin = (u) => {
        const r = (u.role?.roleName || '').toLowerCase().trim();
        const d = (u.userPosition?.designation?.designationName || '').toLowerCase().trim();
        return (
          r.includes('hr admin') ||
          r.includes('hr administrator') ||
          r.includes('hr & admin') ||
          d.includes('hr admin') ||
          d.includes('hr administrator') ||
          d.includes('hr & administration manager') ||
          d.includes('hr & admin manager') ||
          r.includes('super admin') ||
          d.includes('super admin')
        );
      };
      const matches = users.filter(isHrOrAdmin);
      // Prefer HR-specific users if any exist, otherwise fallback to Super Admins
      const hrOnly = matches.filter((u) => {
        const r = (u.role?.roleName || '').toLowerCase();
        const d = (u.userPosition?.designation?.designationName || '').toLowerCase();
        return r.includes('hr') || d.includes('hr');
      });
      return hrOnly.length > 0 ? hrOnly : matches;
    } catch (error) {
      console.error('Error fetching HR Admin users:', error.message);
      return [];
    }
  },

  /**
   * Get HR Administrator details
   */
  async getHRDetails() {
    try {
      const hrUsers = await this.getHRAdminUsers();
      const hrUser = hrUsers[0];
      if (!hrUser) return null;

      return {
        id: hrUser.id,
        name: hrUser.name,
        mail:
          hrUser.userPosition?.officialMailId ||
          hrUser.officialMailId ||
          hrUser.email
      };
    } catch (error) {
      console.error(
        'Error fetching HR Details from Auth API:',
        error.message
      );
      return null;
    }
  },

  /**
   * Get user personal details
   */
  async getUserPersonal(userId) {
    try {
      const response = await axios.get(
        `${AUTH_SERVICE_URL}/userpersonal/findbyuser/${userId}`,
        { headers: getAuthHeaders() }
      );

      return response.data;
    } catch (error) {
      console.error(
        `Error fetching user personal details for ${userId}:`,
        error.message
      );
      return null;
    }
  },

  /**
   * Get user position/employment details
   */
  async getUserPosition(userId) {
    try {
      const response = await axios.get(
        `${AUTH_SERVICE_URL}/position/findbyuser/${userId}`,
        { headers: getAuthHeaders() }
      );

      return response.data;
    } catch (error) {
      console.error(
        `Error fetching user position details for ${userId}:`,
        error.message
      );
      return null;
    }
  },

  /**
   * Get team details and list of team leads for a specific user ID
   */
  async getTeamLeadsByUserId(userId) {
    try {
      const response = await axios.get(
        `${AUTH_SERVICE_URL}/teams/internal/user/${userId}/team-leader`,
        { headers: getAuthHeaders() }
      );

      return response.data || null;
    } catch (error) {
      console.error(`Error fetching team lead details for user ${userId}:`, error.message);
      return null;
    }
  },

  async triggerNotification(id, me, route) {
    try {
      const response = await axios.post(
        `${AUTH_SERVICE_URL}/notifications`,
        { id, me, route },
        { headers: getAuthHeaders() }
      );
      return response.data;
    } catch (error) {
      console.error(`Failed to broadcast microservice notification to user ${id}:`, error.message);
      return null;
    }
  },

  /**
   * Get user details filtering by designation name
   */
  async getUserByDesignation(designationName) {
    try {
      const response = await axios.get(
        `${AUTH_SERVICE_URL}/find?search=${encodeURIComponent(designationName)}`,
        { headers: getAuthHeaders() }
      );

      const users = response.data?.items || (Array.isArray(response.data) ? response.data : []);

      return (
        users.find(
          (u) =>
            u.userPosition?.designation?.designationName === designationName ||
            u.designation?.designationName === designationName
        ) || null
      );
    } catch (error) {
      console.error(`Error fetching user by designation (${designationName}):`, error.message);
      return null;
    }
  },

  /**
   * Get user with reporting manager
   */
  async getUserWithReportingManager(userId) {
    try {
      const [personalData, userBasic] = await Promise.all([
        this.getUserPersonal(userId),
        this.getUserById(userId)
      ]);

      if (personalData) {
        return {
          id: userId,
          name: personalData.name || userBasic?.name || null,
          reportingManagerId: personalData.reportingMangerId || personalData.reportingManagerId || null
        };
      }

      const users = await this.getAllActiveUsers();
      const targetUser = users.find((u) => Number(u.id) === Number(userId));

      if (!targetUser) return userBasic ? { id: userId, name: userBasic.name || null, reportingManagerId: null } : null;

      return {
        id: targetUser.id,
        name: targetUser.name || userBasic?.name || null,
        reportingManagerId:
          targetUser.userPersonal?.reportingMangerId ||
          targetUser.statutoryinfo?.reportingMangerId ||
          targetUser.reportingMangerId ||
          null
      };
    } catch (error) {
      console.error(
        `Error locating manager context for user ${userId}:`,
        error.message
      );
      return null;
    }
  },

  /**
   * Get single user by ID
   */
  async getUserById(userId) {
    try {
      const response = await axios.get(
        `${AUTH_SERVICE_URL}/findone/${userId}`,
        {
          timeout: 3000,
          headers: getAuthHeaders()
        }
      );

      if (!response.data) return { id: userId };

      const user = response.data;

      return {
        id: user.id,
        name: user.fullName || user.name,
        empNo: user.employeeNumber || user.empNo,
        email: user.email
      };
    } catch (error) {
      console.error(
        `AuthService fetch failed for ID ${userId}:`,
        error.message
      );
      return { id: userId };
    }
  },

  async getUsersByIds(userIds) {
    try {
      const response = await axios.post(
        `${AUTH_SERVICE_URL}/users/batch`,
        { userIds },
        { headers: getAuthHeaders() }
      );
      return response.data;
    } catch (error) {
      console.error('Error fetching batch users:', error.message);
      return [];
    }
  }
};

module.exports = authService;
