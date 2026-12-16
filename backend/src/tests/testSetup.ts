import { randomUUID } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongoServer: MongoMemoryServer | undefined;

/**
 * Con `MONGO_TEST_URI` los tests usan ese Mongo (p. ej. el contenedor de
 * `scripts/test-backend-docker.sh`) en vez de descargar y arrancar mongodb-memory-server,
 * que no funciona en equipos sin las librerías o la CPU que exige su binario. Cada archivo
 * de tests usa una base de datos propia, que borra al terminar.
 */
const connectExternal = (uri: string) => mongoose.connect(uri, { dbName: `pai_test_${randomUUID().slice(0, 8)}` });

export const connectDB = async () => {
  const externalUri = process.env.MONGO_TEST_URI;
  if (externalUri) {
    await connectExternal(externalUri);
    return;
  }
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
};

export const closeDB = async () => {
  if (mongoose.connection) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = undefined;
  }
};

export const clearDB = async () => {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
};
