export const profiles = {
  maya: { name: "Maya Chen", portrait: 0 },
  leo: { name: "Leo Martin", portrait: 1 },
  nia: { name: "Nia Brooks", portrait: 2 },
  you: { name: "You", portrait: 3 },
} as const;
export type Actor = keyof typeof profiles;
export const replies = ["I noticed that too.", "I read it differently.", "That changes how I see it."] as const;
export const observations = [
  "I kept coming back to this detail.",
  "I see the passage differently here.",
  "This caught my eye first.",
] as const;
export const fixtures = [
  {
    id: "hess-maya",
    actor: "maya",
    u: 0.29,
    v: 0.69,
    text: "I kept returning to the people at the edge.",
    liked: ["leo", "nia"],
  },
  {
    id: "hess-leo",
    actor: "leo",
    u: 0.52,
    v: 0.59,
    text: "The scale makes the passage feel different.",
    liked: ["maya"],
  },
  {
    id: "hess-nia",
    actor: "nia",
    u: 0.8,
    v: 0.7,
    text: "I want to look at this again after reading.",
    liked: ["maya", "leo"],
  },
  {
    id: "leo-ridge",
    actor: "leo",
    u: 0.67,
    v: 0.4,
    text: "This caught my eye first.",
    liked: [],
  },
] as const;
