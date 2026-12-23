import mongoose from 'mongoose';

const connectDB = (url: string | undefined) => {
  if (!url) throw new Error('MONGO_URL is required');
  return mongoose.connect(url);
};

export default connectDB;
