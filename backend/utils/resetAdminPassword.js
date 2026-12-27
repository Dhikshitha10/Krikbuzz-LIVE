/**
 * Safe Admin Password Reset Script
 *
 * Updates ONLY the passwordHash of the existing `admin@krikbuzz.live` account.
 * Requires `ADMIN_NEW_PASSWORD` in the environment (minimum 8 characters).
 * Never logs or exposes the password, never creates accounts, and never modifies FAN users.
 */

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { config } = require('../config/env');
const { connectDB } = require('../config/db');
const User = require('../models/User');

const TARGET_ADMIN_EMAIL = 'admin@krikbuzz.live';
const BCRYPT_SALT_ROUNDS = 12;

async function resetAdminPassword() {
  const newPassword = process.env.ADMIN_NEW_PASSWORD || '';

  if (!config.mongoUri) {
    console.error('Error: MONGODB_URI must be set in backend/.env.');
    process.exitCode = 1;
    return;
  }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    console.error('Error: ADMIN_NEW_PASSWORD environment variable must be at least 8 characters.');
    process.exitCode = 1;
    return;
  }

  const connected = await connectDB();
  if (!connected) {
    console.error('Error: Could not connect to MongoDB Atlas.');
    process.exitCode = 1;
    return;
  }

  try {
    const adminUser = await User.findOne({
      email: TARGET_ADMIN_EMAIL,
      role: 'admin',
    });

    if (!adminUser) {
      console.error(`Error: Existing admin account "${TARGET_ADMIN_EMAIL}" was not found.`);
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

    const result = await User.updateOne(
      { _id: adminUser._id, email: TARGET_ADMIN_EMAIL, role: 'admin' },
      { $set: { passwordHash } }
    );

    if (result.matchedCount !== 1) {
      console.error('Error: Failed to match the target admin account.');
      process.exitCode = 1;
      return;
    }

    console.log(`Password hash updated successfully for ${TARGET_ADMIN_EMAIL} (role: admin preserved).`);
  } finally {
    delete process.env.ADMIN_NEW_PASSWORD;
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

resetAdminPassword().catch((err) => {
  delete process.env.ADMIN_NEW_PASSWORD;
  console.error('Admin password reset failed:', err.message);
  process.exit(1);
});
