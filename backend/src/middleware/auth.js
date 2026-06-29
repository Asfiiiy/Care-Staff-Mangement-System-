const jwt = require('jsonwebtoken');
const { error } = require('../utils/response');

function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return error(res, 'Missing or malformed Authorization header', 401);
    }

    const accessSecret =
      process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
    const decoded = jwt.verify(token, accessSecret);

    // Attach the decoded payload: { id, employee_id, name, email, role_id }.
    // `roleId` alias kept for middleware that expects camelCase.
    req.user = { ...decoded, roleId: decoded.role_id };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return error(res, 'Access token expired', 401);
    }
    return error(res, 'Invalid access token', 401);
  }
}

module.exports = authenticate;
