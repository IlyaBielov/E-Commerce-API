// Заглушка для курсу, яка симулює відповідь платіжного сервісу.
export const fakeStripeAPI = async ({ amount }: { amount: number; currency: string }) => {
  const client_secret = 'someRandomValue';
  return { client_secret, amount };
};
