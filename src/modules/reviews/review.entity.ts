export interface ReviewEntity {
  id: string;
  user: string;
  product: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewRatingSummary = {
  averageRating: number;
  numOfReviews: number;
};
