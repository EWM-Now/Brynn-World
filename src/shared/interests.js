// The interests a planet can pick (up to MAX_INTERESTS), used for discovery ("planets like this").
// A fixed list keeps search and matching clean. Add new ones at the end; never reuse an id.
export const INTERESTS = [
  { id: 'gaming', name: 'Gaming', emoji: '🎮' },
  { id: 'streaming', name: 'Streaming', emoji: '🎥' },
  { id: 'art', name: 'Art', emoji: '🎨' },
  { id: 'music', name: 'Music', emoji: '🎵' },
  { id: 'singing', name: 'Singing', emoji: '🎤' },
  { id: 'writing', name: 'Writing', emoji: '✍️' },
  { id: 'books', name: 'Books', emoji: '📚' },
  { id: 'anime', name: 'Anime', emoji: '🌸' },
  { id: 'cosplay', name: 'Cosplay', emoji: '🎭' },
  { id: 'crafts', name: 'Crafts', emoji: '🧶' },
  { id: 'photography', name: 'Photography', emoji: '📷' },
  { id: 'cooking', name: 'Cooking', emoji: '🍳' },
  { id: 'plants', name: 'Plants', emoji: '🪴' },
  { id: 'pets', name: 'Pets', emoji: '🐾' },
  { id: 'fitness', name: 'Fitness', emoji: '💪' },
  { id: 'tech', name: 'Tech', emoji: '💻' },
  { id: 'science', name: 'Science', emoji: '🔬' },
  { id: 'space', name: 'Space', emoji: '🚀' },
  { id: 'fashion', name: 'Fashion', emoji: '👗' },
  { id: 'movies', name: 'Movies & TV', emoji: '🎬' },
  { id: 'learning', name: 'Learning', emoji: '🎓' },
  { id: 'nature', name: 'Nature', emoji: '🌿' },
  { id: 'cozy', name: 'Cozy vibes', emoji: '🍵' },
  { id: 'community', name: 'Community', emoji: '🤝' },
];
export const MAX_INTERESTS = 5;
const IDS = new Set(INTERESTS.map((i) => i.id));

/** Any list → known interest ids, no repeats, at most MAX_INTERESTS. */
export const cleanInterests = (list) => [...new Set((Array.isArray(list) ? list : []).map(String).filter((id) => IDS.has(id)))].slice(0, MAX_INTERESTS);
