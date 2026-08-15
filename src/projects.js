/* projects.js — everything a visitor reads, in one place.
   Add a project, tweak a tagline, or change a link without touching the scene. */

export const TOOLS = [
  'JavaScript', 'TypeScript', 'React', 'Node.js', 'Express', 'MongoDB', 'Python',
  'OpenCV', 'MediaPipe', 'Three.js', 'Laravel', 'C', 'Java', 'Machine Learning'
];

/* Projects. `view` maps each card to a live 3D camera (see world.js CARD_VIEWS). */
export const PROJECTS = [
  {
    id: 'aether-os',
    title: 'AETHER OS',
    category: 'AI × Vision',
    tagline: 'An AI-powered computer-vision operating system for the browser.',
    description: 'A vision layer, a voice, and a mind in one tab — gestures become pointer input, the face mesh becomes presence, and intent becomes action.',
    technologies: ['React', 'TypeScript', 'OpenCV', 'MediaPipe', 'Socket.IO', 'MongoDB'],
    github: 'https://github.com/Rishi-Dev-pro/AETHER-OS',
    live: null,
    view: 0,
    sceneTheme: 'vision'
  },
  {
    id: 'callbuddy',
    title: 'CallBuddy AI',
    category: 'Voice × Real-time',
    tagline: 'An AI voice agent you can actually call.',
    description: 'WebRTC audio straight into a speech pipeline — recognition, synthesis, and a real-time brain that holds the conversation on the line.',
    technologies: ['WebRTC', 'Socket.IO', 'Speech', 'Node.js', 'Express'],
    github: 'https://github.com/Rishi-Dev-pro/CallBuddy-AI',
    live: null,
    view: 1,
    sceneTheme: 'signal'
  },
  {
    id: 'vn-media',
    title: 'VN Media',
    category: 'Voice × Social',
    tagline: 'A voice-note sharing platform — record it, share it, find it.',
    description: 'Full-stack voice-note platform: audio upload with metadata, JWT auth, real-time notifications, likes, albums, follows, comments, and tag-based discovery — an API-first backend built to serve web and mobile clients.',
    technologies: ['Express', 'MongoDB', 'Socket.IO', 'React', 'TypeScript', 'JWT'],
    github: 'https://github.com/Rishi-Dev-pro/VN-media',
    live: null,
    view: 2,
    sceneTheme: 'structure'
  }
];

export const EXPERIMENTS = [
  { tag: 'CV', title: 'Computer Vision', text: 'Teaching browsers to see — faces, hands, gestures, intent.' },
  { tag: 'AI', title: 'AI Companions', text: 'Systems with a presence you can talk to.' },
  { tag: 'HCI', title: 'Gesture Interfaces', text: 'The pointer is a suggestion, not a law.' },
  { tag: 'OS', title: 'Browser OS', text: 'An operating system that lives in a tab.' },
  { tag: 'RT', title: 'Real-time Systems', text: 'Things that must not wait for a refresh.' }
];

/* Contact links — the single place to point the whole page at real profiles. */
export const LINKS = {
  github:  'https://github.com/Rishi-Dev-pro',
  linkedin:'https://www.linkedin.com/in/rishi-shaw-389800389/',
  email:   'mailto:rishishaw23022006@gmail.com'
};

/* Floating technology labels, placed into the 3D environment near chapter 02 */
export const TECH_FLOATS = [
  { text: 'JavaScript', x: -7.6, y: 2.4, z: -8.0 },
  { text: 'TypeScript', x: -4.9, y: 4.6, z: -12.5 },
  { text: 'React',      x: -8.6, y: 5.4, z: -15.0 },
  { text: 'Python',     x: -2.6, y: 6.2, z: -17.5 },
  { text: 'OpenCV',     x: -6.4, y: 1.9, z: -18.6 },
  { text: 'MediaPipe',  x: -1.4, y: 3.0, z: -21.0 },
  { text: 'Three.js',   x: -8.2, y: 3.6, z: -22.4 },
  { text: 'Node.js',    x: -4.4, y: 7.4, z: -23.8 },
  { text: 'MongoDB',    x: -9.8, y: 2.8, z: -26.4 },
  { text: 'ML',         x: -2.9, y: 8.0, z: -28.0 },
  { text: 'Socket.IO',  x: -7.0, y: 5.8, z: -30.5 },
  { text: 'Laravel',    x: -3.8, y: 1.6, z: -31.5 },
  { text: 'Computer Vision', x: -10.8, y: 6.8, z: -20.0 },
  { text: 'Real-time',  x: -5.6, y: 8.6, z: -33.0 }
];
