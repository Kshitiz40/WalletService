import dotenv from 'dotenv';
dotenv.config();

import app from './app';
import sequelize from './config/db';
// importing models/index.ts runs all the model inits and associations
import './models/index';

const PORT = process.env.PORT || 3000;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established');

    // sync creates the tables if they don't exist yet.
    // force: false means it won't drop existing tables.
    await sequelize.sync({ force: false });
    console.log('Database synced');

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
