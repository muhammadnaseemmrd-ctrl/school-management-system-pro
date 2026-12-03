// Connecting to the cameras a school already owns (PRD E34, the AI roadmap's "safer classrooms").
//
// Three things worth knowing, because they decide the whole design:
//
//  1. RTSP is the only thing nearly every camera has in common. Each maker puts the stream on its own path, so the
//     paths are listed here rather than asked of the school.
//  2. An old analog camera has no network at all. It reaches the world only through the DVR it is wired into, so an
//     analog camera is addressed as a channel number on its DVR — which is why every profile takes a channel.
//  3. A school's cameras sit on the school's own network. Aulensia cannot reach them and does not try: a small bridge
//     on the school's own machine reads the stream, decides locally, and sends up a sentence about what it saw.
//     No video, no still picture and no face ever leaves the school. The clip stays on the school's own disk and the
//     alert carries only its name there.
//
// The password is deliberately not stored. It is typed into the bridge's own file on the school's machine, and the
// server keeps only the address, the maker and the channel.

const PLACEHOLDER = { user: '{USER}', pass: '{PASSWORD}' };

// {channel} is 1-based. {pad} is the two-digit channel some makers use (channel 3 -> "3").
const BRANDS = [
  {
    id: 'hikvision', label: 'Hikvision (and most Hikvision DVRs)', port: 554, onvif: true,
    main: '/Streaming/Channels/{channel}01', sub: '/Streaming/Channels/{channel}02',
    note: 'Also covers many re-badged Hikvision recorders. On a DVR the channel is the socket the analog camera is plugged into.',
  },
  {
    id: 'dahua', label: 'Dahua, CP Plus, Imou (and their DVRs)', port: 554, onvif: true,
    main: '/cam/realmonitor?channel={channel}&subtype=0', sub: '/cam/realmonitor?channel={channel}&subtype=1',
    note: 'CP Plus and Imou are built on Dahua firmware and use the same address.',
  },
  {
    id: 'uniview', label: 'Uniview (UNV)', port: 554, onvif: true,
    main: '/media/video{channel}', sub: '/media/video{channel}_1',
    note: 'Older Uniview firmware uses /unicast/c{channel}/s0/live instead. Try the other one if the test fails.',
  },
  {
    id: 'tplink', label: 'TP-Link VIGI', port: 554, onvif: true,
    main: '/stream1', sub: '/stream2',
    note: 'VIGI cameras work. Tapo home cameras often need RTSP switched on in the Tapo app first, and some models never allow it.',
  },
  {
    id: 'reolink', label: 'Reolink', port: 554, onvif: true,
    main: '/h264Preview_{pad}_main', sub: '/h264Preview_{pad}_sub',
    note: 'Battery-powered Reolink models sleep and will miss events; use a mains-powered one.',
  },
  {
    id: 'hanwha', label: 'Hanwha, Samsung (Wisenet)', port: 554, onvif: true,
    main: '/profile1/media.smp', sub: '/profile2/media.smp', note: '',
  },
  { id: 'axis', label: 'Axis', port: 554, onvif: true, main: '/axis-media/media.amp', sub: '/axis-media/media.amp?resolution=640x360', note: '' },
  { id: 'vivotek', label: 'Vivotek', port: 554, onvif: true, main: '/live.sdp', sub: '/live2.sdp', note: '' },
  { id: 'bosch', label: 'Bosch', port: 554, onvif: true, main: '/rtsp_tunnel', sub: '/rtsp_tunnel?inst=2', note: '' },
  {
    id: 'onvif', label: 'Something else that speaks ONVIF', port: 554, onvif: true, main: '', sub: '',
    note: 'The bridge asks the camera itself for its stream address. Works on most cameras made after about 2014.',
  },
  {
    id: 'custom', label: 'I will paste the RTSP address myself', port: 554, onvif: false, main: '', sub: '',
    note: 'Use this when the maker is not listed, or when the camera’s manual gives an address of its own.',
  },
];

const BRAND_IDS = BRANDS.map((b) => b.id);
const byId = (id) => BRANDS.find((b) => b.id === String(id)) || null;

// What a school cannot connect, said plainly rather than discovered after they have bought a box.
const CANNOT = [
  'A camera that only works through its maker’s phone app and has no RTSP setting. Some Tapo, Ring, Blink and Nest models are like this.',
  'A camera whose admin password nobody at the school still has. The password cannot be recovered from outside the camera.',
  'A fully analog camera with no DVR. It has to be plugged into a recorder that can put the picture on the network.',
  'A camera on a different network from the bridge, with no route between them.',
];

const path = (template, { channel = 1 }) => String(template || '')
  .replace(/\{channel\}/g, String(channel))
  .replace(/\{pad\}/g, String(channel).padStart(2, '0'));

// The address, with the password left as a placeholder. The real one is only ever typed on the school's own machine.
const urlFor = ({ brand, host, port, channel = 1, stream = 'main', custom = '' }) => {
  if (brand === 'custom') return String(custom || '');
  const b = byId(brand);
  if (!b) return '';
  if (brand === 'onvif') return '';   // the bridge asks the camera
  const tail = path(stream === 'sub' ? b.sub : b.main, { channel });
  if (!tail) return '';
  return `rtsp://${PLACEHOLDER.user}:${PLACEHOLDER.pass}@${host}:${port || b.port}${tail}`;
};

const catalogue = () => ({
  brands: BRANDS.map((b) => ({ id: b.id, label: b.label, port: b.port, onvif: b.onvif, note: b.note, hasTemplate: !!b.main })),
  cannot: CANNOT,
  streams: [{ id: 'main', label: 'Main stream (sharper, heavier)' }, { id: 'sub', label: 'Second stream (lighter, usually enough)' }],
  transports: [{ id: 'tcp', label: 'TCP (steadier)' }, { id: 'udp', label: 'UDP (lower delay)' }],
  watches: [
    { id: 'fall', label: 'Somebody may have fallen', note: 'A person on the floor who stays there.' },
    { id: 'crowd', label: 'An unusual crowd', note: 'Many more people in one place than normal for that time.' },
    { id: 'tamper', label: 'The camera was moved or covered', note: 'The picture changes all at once, or goes dark.' },
  ],
});

module.exports = { BRANDS, BRAND_IDS, byId, CANNOT, urlFor, catalogue, PLACEHOLDER };
