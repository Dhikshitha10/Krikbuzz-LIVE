/**
 * Secure Admin Bootstrap Script
 *
 * Creates or promotes an admin user using environment variables:
 *   ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME (optional, defaults to "Platform Admin")
 *
 * Usage:
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=StrongPassword123! npm run bootstrap:admin
 */

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { config } = require('../config/env');
const { connectDB } = require('../config/db');
const User = require('../models/User');

async function bootstrapAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = (process.env.ADMIN_NAME || 'Platform Admin').trim();

  if (!config.mongoUri) {
    console.error('Error: MONGODB_URI must be set in backend/.env');
    process.exit(1);
  }

  if (!email) {
    console.error('Error: ADMIN_EMAIL environment variable is required.');
    process.exit(1);
  }

  const connected = await connectDB();
  if (!connected) {
    console.error('Error: Could not connect to MongoDB.');
    process.exit(1);
  }

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === 'admin') {
        console.log(`User ${email} is already an admin.`);
      } else {
        existing.role = 'admin';
        await existing.save();
        console.log(`Promoted existing user ${email} to admin.`);
      }
    } else {
      if (password.length < 8) {
        console.error('Error: ADMIN_PASSWORD (min 8 chars) is required when creating a new admin.');
        process.exit(1);
      }
      const passwordHash = await bcrypt.hash(password, 12);
      await User.create({
        name,
        email,
        passwordHash,
        role: 'admin',
      });
      console.log(`Created new admin user: ${email}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

bootstrapAdmin().catch((err) => {
  console.error('Admin bootstrap failed:', err.message);
  process.exit(1);
});
