const paths = {
  send:'<path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3"/>',
  heart: '<path d="M12 21 3 12C-3 4 7 0 12 7 17 0 27 4 21 12Z"/>',
  settings:
    '<path d="M4 7h8m4 0h4M4 17h4m4 0h8"/><circle cx="14" cy="7" r="2.4"/><circle cx="10" cy="17" r="2.4"/>',
  toggle:
    '<path d="M11.8 2.5c.8 5.5 2.7 8.1 8.8 9.1-6.1 1-8 3.3-8.8 9.7-.7-6.4-2.6-8.7-8.5-9.7 5.9-1 7.8-3.6 8.5-9.1Z"/><path d="M19.2 2.6v4.3M17 4.8h4.4M4.4 16.8v3.6M2.6 18.6h3.6"/>',
  field:
    '<circle cx="5" cy="5" r="1.2"/><circle cx="19" cy="5" r="1.2"/><circle cx="5" cy="19" r="1.2"/><circle cx="19" cy="19" r="1.2"/><path d="M12 1.8v2M12 20.2v2M1.8 12h2M20.2 12h2M12 6.5q.6 5 5.5 5.5-5 .5-5.5 5.5Q11.4 12.5 6.5 12q5-.5 5.5-5.5Z"/>',
  hands:
    '<path d="m7 12.2-.4-6.8c-.1-2.2 3-2.4 3.1-.2l.4 5.1-.2-7.2c0-2.1 3-2.2 3.1-.1l.3 7.1.1-5.9c0-2.2 3-2.1 3 .1l.1 6.6.4-3.9c.2-2 3-1.8 2.9.4l-.2 7.2c-.1 4.8-2.9 7.4-6.8 7.4-3.2 0-5.2-1.5-7-4.1l-3-4.8c-1.1-1.8 1.1-3.6 2.6-2L7.2 13"/>',
  music:
    '<path d="M9 17.4V5.5L20 3v12M9 9l11-2.5"/><ellipse cx="6.1" cy="17.9" rx="2.9" ry="2.2" transform="rotate(-15 6 18)"/><ellipse cx="17" cy="15.45" rx="2.9" ry="2.2" transform="rotate(-15 17 15)"/>',
  mute: '<path d="M9.2 17.6v-5.8m0-5.8L20 3v11.8M12 9l8-1.9M3 3l18 18"/><ellipse cx="6.3" cy="18.1" rx="2.9" ry="2.15" transform="rotate(-15 6 18)"/><path d="M15 14.2c2.1-1.9 5-1.3 5 .9q0 1.1-1.3 1.9"/>',
  replay: '<path d="M4.1 9a8.3 8.3 0 1 1-.3 5.5M4 3.6 3.9 9 9.3 9"/><path d="M11 9.3v5.5l4-2.75Z"/>',
  screen: '<path d="M3.4 9V3.4H9M15 3.4h5.6V9m0 6v5.6H15m-6 0H3.4V15"/>',
  exit: '<path d="M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6"/>',
}
export function svg(name: keyof typeof paths) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>'
}
