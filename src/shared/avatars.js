// The picture choices for a citizen's profile (the server keeps the same list of names).
export const AVATARS = {
  star: '⭐', moon: '🌙', planet: '🪐', rocket: '🚀', comet: '☄️', alien: '👽', cat: '🐱', fox: '🦊',
  frog: '🐸', bunny: '🐰', bear: '🐻', ghost: '👻', flower: '🌸', mushroom: '🍄', crystal: '🔮', sparkles: '✨',
};
export const avatarEmoji = (key) => AVATARS[key] || '⭐';
