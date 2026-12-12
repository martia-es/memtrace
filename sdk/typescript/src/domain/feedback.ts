export type Rating = "up" | "down" | 1 | -1;

const RATINGS = new Map<Rating, 1 | -1>([["up", 1], ["down", -1], [1, 1], [-1, -1]]);

export function ratingValue(rating: Rating): 1 | -1 {
  const value = RATINGS.get(rating);
  if (value === undefined) throw new Error("rating must be 'up', 'down', 1 or -1");
  return value;
}
