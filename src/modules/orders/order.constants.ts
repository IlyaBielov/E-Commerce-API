// as const зберігає точні статуси для типу й валідації Mongoose.
export const ORDER_STATUSES = ['pending', 'failed', 'paid', 'delivered', 'canceled'] as const;
