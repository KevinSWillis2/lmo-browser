/** Data-driven upvote/downvote sound map. Add a person by appending one object. */
export const DEFAULT_VOICE_RULES = [
  {
    id: "bob-hothman",
    label: "eBob / Hothman",
    aliases: [
      "ebob",
      "e bob",
      "ebob junior",
      "bob junior",
      "meteor bob",
      "meteor bob junior",
      "doom bob",
      "*bob*",
      "*bob junior",
      "bob",
      "dennis hothman",
      "hothman",
    ],
    match: "bob-word",
    upvote: {
      clipDir: "/sounds/bob",
      clips: [
        "/sounds/bob/ooh-1.mp3",
        "/sounds/bob/ooh-2.mp3",
        "/sounds/bob/ooh-3.mp3",
        "/sounds/bob/legacy-up-1.mp3",
        "/sounds/bob/legacy-up-2.mp3",
        "/sounds/bob/legacy-up-3.mp3",
        "/sounds/bob/legacy-up-4.mp3",
        "/sounds/bob/legacy-up-5.mp3",
        "/sounds/bob/legacy-up-6.mp3",
        "/sounds/bob/legacy-up-7.mp3",
        "/sounds/bob/legacy-up-8.mp3",
      ],
      speech: ["Ooh!", "Aah, thank you!", "Mmm!", "Ooh, nice!", "Well, hello there.", "Mmm, thank you!", "Ooh, cheeky!", "Aah, you are sweet."],
      speechVoice: "female",
    },
    downvote: {
      clips: ["/sounds/bob-down-1.mp3", "/sounds/bob-down-2.mp3"],
      speech: [
        "Are you sure you don't want to reconsider that downvote?",
        "Your downvote hurts a real person. Is that really what you want to do?",
      ],
      speechVoice: "female",
      alternate: true,
    },
  },
  {
    id: "yancy",
    label: "Yancy / Sir Yancelot",
    aliases: ["yancy", "sir yancelot", "yancelot"],
    upvote: {
      clips: ["/sounds/yancy-up.mp3"],
      speech: ["Indubitably."],
      speechVoice: "british",
    },
  },
  {
    id: "manimal",
    label: "Manimal",
    aliases: ["manimal"],
    upvote: {
      clips: ["/sounds/manimal-up.mp3"],
      speech: ["Thanks, I'm already rich and incredibly handsome, but I'll take it."],
      speechVoice: "deep",
    },
  },
  {
    id: "dom",
    label: "Dom",
    aliases: ["dom"],
    upvote: {
      clips: ["/sounds/dom-up.mp3"],
      speech: ["Thanks, but I still hate you."],
      speechVoice: "deadpan",
    },
  },
  {
    id: "dc",
    label: "DC / Dank Cthulhu",
    aliases: ["dc", "d.c.", "dank cthulhu", "dank cthulu", "dankcthulhu", "banned as dc", "banned as dank cthulhu"],
    upvote: {
      clips: ["/sounds/dc-up.mp3"],
      speech: ["Thanks, but your praise is meaningless."],
      speechVoice: "dry",
    },
  },
  {
    id: "unavailable",
    label: "Content Unavailable",
    aliases: ["content unavailable"],
    upvote: {
      clips: ["/sounds/unavailable-up.mp3"],
      speech: ["What part of unavailable do you not understand?"],
      speechVoice: "sarcastic",
    },
  },
  {
    id: "rathtar",
    label: "Rathtars / Necron",
    aliases: [
      "hauling them rathtars",
      "rowdy roddy rathtars",
      "rathtars",
      "rathtar",
      "necron",
    ],
    upvote: {
      clips: ["/sounds/rathtar-up.mp3"],
      speech: ["Chili has beans!"],
      speechVoice: "energetic",
    },
  },
  {
    id: "arcanaut",
    label: "Arcanaut",
    aliases: ["arcanaut", "aircanaut", "ai rcanaut", "ai.rcanaut", "arcanaut textwall ranger", "ai.rcanaut gpt"],
    match: "contains",
    upvote: {
      clips: ["/sounds/arcanaut-up.mp3"],
      speech: ["Arcanaut online."],
      speechVoice: "deadpan",
    },
  },
  {
    id: "rayray",
    label: "RayRay",
    aliases: ["rayray", "ray ray", "ray-ray"],
    upvote: {
      clips: ["/sounds/rayray-up.mp3"],
      speech: ["Danke schön!"],
      speechVoice: "energetic",
    },
  },
  {
    id: "kittybumps",
    label: "KittyBumps",
    aliases: ["kittybumps", "kitty bumps", "kittybump"],
    upvote: {
      clips: ["/sounds/kittybumps-up.mp3"],
      speech: ["Meow!"],
      speechVoice: "female",
    },
  },
  {
    id: "volbeck",
    label: "Volbeck",
    aliases: ["volbeck", "vol bek"],
    upvote: {
      clips: ["/sounds/volbeck-up.mp3"],
      speech: ["Oh, you know him?"],
      speechVoice: "deadpan",
    },
  },
  {
    id: "winston",
    label: "Winston C. Smith",
    aliases: ["winston c smith", "winston c. smith", "winston smith", "winstoncsmith"],
    upvote: {
      clips: ["/sounds/winston-up.mp3"],
      speech: ["If there is hope, it lies in the proles."],
      speechVoice: "british",
    },
  },
  {
    id: "tyrano",
    label: "TyranosaurusReich",
    aliases: [
      "tyranosaurusreich",
      "tyrannosaurusreich",
      "tyranosaurus reich",
      "tyrannosaurus reich",
      "tyranosaurus",
      "tyrannosaurus",
    ],
    match: "contains",
    upvote: {
      clips: ["/sounds/tyrano-up.mp3"],
      speech: ["Say, Jim! Whoo! ... That's a bad outfit!"],
      speechVoice: "energetic",
    },
  },
];

export const BOB_CLIP_DIR = "/sounds/bob";
