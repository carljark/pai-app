import request from 'supertest';
import { app } from '../server';
import mongoose from 'mongoose';

import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../middlewares/auth.middleware';

/**
 * El registro de peticiones se guarda sin hacer esperar al cliente: espera a que aparezca el que
 * cumpla el filtro (o falla a los 3 s).
 */
export const waitForRequestLog = async (filter: Record<string, unknown>): Promise<any> => {
  const RequestLog = mongoose.model('RequestLog');
  for (let attempt = 0; attempt < 60; attempt++) {
    const log = await RequestLog.findOne(filter).sort({ createdAt: -1 }).lean();
    if (log) return log;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`No se ha registrado ninguna petición con ${JSON.stringify(filter)}`);
};

export const createTestUser = async (role: 'pending' | 'teacher' | 'admin', email: string) => {
  const User = mongoose.model('User');
  const user = new User({ name: 'Test User', email, password: 'hashedpassword', role });
  await user.save();
  
  const token = jwt.sign({ _id: user._id, role: user.role, name: user.name, email: user.email, canUseAi: user.canUseAi }, JWT_SECRET, { expiresIn: '1h' });
  return { token, user: { _id: user._id, name: user.name, email: user.email, role: user.role, canUseAi: user.canUseAi } };
};
