// Every word the app shows. To add a language: copy `en` as, say, `uk`, translate it, and add it to `all`.
// The font files already hold Cyrillic letters.
const en = {
  app: 'Vibe Camera',
  start: {
    title: ['Vibe', 'Camera'],
    lead: 'Point it at a face. It picks their vibe.',
    button: 'Start',
    sound: 'Turns on your camera and the music',
    privacy: 'Faces stay on this phone. Nothing is uploaded, and only the photos and clips you save are kept.',
  },
  loading: {
    camera: 'Opening the camera',
    tracker: 'Learning to spot faces',
    first: 'The first start takes a moment. After that it works offline.',
  },
  problem: {
    refused: {
      title: 'The camera is blocked',
      body: 'The app needs your camera to see faces. To allow it in Chrome:',
      steps: ['Tap the icon left of the web address.', 'Open Permissions and turn on Camera.', 'Come back here and try again.'],
      installed: ['Hold the app’s icon on your home screen and tap App info.', 'Open Permissions, then Camera, and allow it.', 'Come back here and try again.'],
    },
    none: { title: 'No camera found', body: 'This device doesn’t show a camera to the browser. If you plugged one in just now, try again.', steps: [] as string[] },
    busy: { title: 'The camera is in use', body: 'Another app or tab has it right now. Close that one, then try again.', steps: [] as string[] },
    insecure: { title: 'This address can’t use the camera', body: 'Browsers give the camera only to secure pages. Open the address that starts with https://.', steps: [] as string[] },
    unsupported: { title: 'This browser can’t do it', body: 'The app needs a newer browser with camera and 3D graphics. An up-to-date Chrome works.', steps: [] as string[] },
    lost: { title: 'The camera stopped', body: 'The phone took the camera away, maybe for a call or another app.', steps: [] as string[] },
    tracker: { title: 'Face tracking didn’t load', body: 'It is a 17 MB download the first time. Check your connection, then try again.', steps: [] as string[] },
    retry: 'Try again',
  },
  live: {
    nobody: 'Point me at someone',
    nobodyMore: 'About arm’s length to a metre and a half works best.',
    looking: 'Reading the vibe',
    shutter: 'Take a photo. Hold for a clip.',
    flip: 'Switch camera',
    mute: 'Turn sound off',
    unmute: 'Turn sound on',
    torchOn: 'Turn light on',
    torchOff: 'Turn light off',
    list: 'All vibes',
    shuffle: 'Another vibe',
    face: 'Another vibe for this person',
    hintTap: 'Tap a face for another vibe',
    hintHold: 'Hold the button for a clip',
    recording: 'Recording',
  },
  list: {
    title: 'Pick a vibe',
    auto: 'Surprise me',
    autoMore: 'The face decides',
    close: 'Close',
    now: 'On now',
  },
  review: {
    photo: 'Your photo',
    clip: 'Your clip',
    share: 'Share',
    save: 'Save',
    saved: 'Saved',
    close: 'Back to the camera',
    shareText: 'Made with Vibe Camera',
    failed: 'That didn’t work. Try once more.',
    clipUnsupported: 'This browser can’t record clips. Photos work.',
  },
  install: { title: 'Keep it on your phone', body: 'Opens like an app and works offline.', yes: 'Install', no: 'Not now' },
  vibes: {
    count: ['Midnight Count', 'Never seen before sunset'],
    hero: ['Big Finale', 'One more episode and it’s on'],
    starlight: ['Starlight Wand', 'Sparkles are a full-time job'],
    frost: ['Frost Monarch', 'Chill, but make it royal'],
    mirrorball: ['Mirrorball', 'The dance floor came to you'],
    neon: ['Neon Driver', 'Zero traffic, all night'],
    dream: ['Counting Sheep', 'Five more minutes'],
    parrot: ['Captain Parrot', 'The bird does the talking'],
    noon: ['High Noon', 'This room is big enough for both of us'],
    noir: ['Case File', 'The snacks were gone. So was the alibi.'],
    vinok: ['Vinok', 'Sunday best, any day'],
    dragon: ['Dragon Mood', 'Breathe in. Breathe fire.'],
    orbit: ['Goldfish Orbit', 'Small bowl, big mission'],
    wig: ['Powdered Wig', 'The hair arrived by ship'],
    countdown: ['Countdown', 'It’s midnight somewhere'],
    duck: ['Bath Time', 'The duck is in charge'],
  } as Record<string, [string, string]>,
};
export type Text = typeof en;
const all: Record<string, Text> = { en };
const lang = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2);
export const T: Text = all[lang] ?? en;
export const LANG = all[lang] ? lang : 'en';
export const vibeName = (id: string) => T.vibes[id]?.[0] ?? id;
export const vibeLine = (id: string) => T.vibes[id]?.[1] ?? '';
