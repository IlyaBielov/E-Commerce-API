import mongoose from 'mongoose';

const connectDB = (url: string | undefined) => {
  if (!url) throw new Error('MONGO_URL is required');
  return mongoose.connect(url).then(async connection => {
    // Унікальні індекси мають діяти вже під час першого HTTP-запиту.
    await Promise.all(Object.values(connection.models).map(model => model.init()));
    return connection;
  });
};

export default connectDB;
