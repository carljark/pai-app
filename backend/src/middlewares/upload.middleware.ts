import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { keepRequestContext } from '../services/request-context';

const UPLOAD_METHODS = ['single', 'array', 'fields', 'any', 'none'] as const;

/** Los middlewares de subida conservan el contexto de la petición (ver `keepRequestContext`). */
const withRequestContext = (upload: multer.Multer): multer.Multer => {
  for (const method of UPLOAD_METHODS) {
    const original = (upload as any)[method].bind(upload);
    (upload as any)[method] = (...args: unknown[]) => keepRequestContext(original(...args));
  }
  return upload;
};

export const uploadMemory = withRequestContext(multer({ storage: multer.memoryStorage() }));

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const projectId = req.params.id as string;
    const dir = path.join(process.cwd(), 'uploads', projectId);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, file.originalname);
  }
});

export const uploadDisk = withRequestContext(multer({ storage: diskStorage }));
