// The emoji picker's list (Easter eggs and anywhere else emojis are chosen): common emojis with search words, plus our own drawn icons.
// Our icons use the :name: codes that components/EmojiGlyph.tsx draws.
export interface EmojiGroup { name: string; items: [string, string][] }

const g = (name: string, s: string): EmojiGroup => ({ name, items: s.trim().split(/\n/).map(l => { const [e, ...w] = l.trim().split(' '); return [e, w.join(' ')] as [string, string] }) })

export const EMOJI_GROUPS: EmojiGroup[] = [
  g('Babson Radio', `
:br: beaver babson radio logo
:pgh-bridge: pittsburgh bridge
:pgh-helmet: pittsburgh helmet football
:pgh-stadium: pittsburgh stadium
:pgh-heart: pittsburgh heart
:pgh-pirate: pittsburgh pirate`),
  g('Music', `
🎵 note music
🎶 notes music
🎤 microphone mic sing karaoke
🎧 headphones listen dj
🎸 guitar rock
🎹 piano keys
🥁 drum drums
🎷 saxophone sax jazz
🎺 trumpet horn
🎻 violin strings
🪕 banjo country
📻 radio
🔊 loud speaker volume
💿 cd disc album
📀 dvd disc
🎙️ studio microphone podcast
🎚️ slider mixer
🎛️ knobs control
🪩 disco ball dance party
🤘 rock on horns metal
🕺 dance man disco
💃 dance woman salsa`),
  g('Faces', `
😀 grin happy
😂 laugh tears joy
🤣 rofl laugh
😊 smile blush
😍 love heart eyes
🥰 love hearts
😎 cool sunglasses
🤩 star struck wow
🥳 party celebrate
😭 cry sob
😢 sad tear
😮 wow surprised
🤯 mind blown
😴 sleep tired
🤔 think hmm
🙃 upside down silly
😬 grimace awkward
😤 huff mad
😡 angry
🥶 cold freezing
🥵 hot
🤠 cowboy
👻 ghost spooky
💀 skull dead
🤖 robot
👽 alien`),
  g('Hands and people', `
👍 thumbs up yes like
👎 thumbs down no
👏 clap applause
🙌 raise hands praise
🙏 pray please thanks
💪 strong flex
✌️ peace victory
🤙 call me shaka
👋 wave hello bye
🫶 heart hands love
🤝 handshake deal
👀 eyes look
🫡 salute`),
  g('Hearts and symbols', `
❤️ red heart love
🧡 orange heart
💛 yellow heart
💚 green heart
💙 blue heart
💜 purple heart
🖤 black heart
🤍 white heart
💔 broken heart
💯 hundred perfect
🔥 fire lit hot
✨ sparkles magic
⭐ star
🌟 glowing star
⚡ lightning electric
💥 boom bang
💫 dizzy
❗ exclamation
❓ question
✅ check yes done
❌ cross no
🎯 target bullseye
🏆 trophy win
🥇 gold medal first`),
  g('Nature and food', `
🌈 rainbow
☀️ sun sunny
🌙 moon night
❄️ snow snowflake winter
🌊 wave ocean
🌸 blossom flower spring
🌻 sunflower
🍂 leaf fall autumn
🎄 christmas tree
🌵 cactus
🍕 pizza
🍔 burger
🍟 fries
🌮 taco
🍩 donut
🍪 cookie
🎂 cake birthday
🍿 popcorn movie
☕ coffee
🧋 boba bubble tea
🍦 ice cream
🍉 watermelon summer
🦫 beaver
🐶 dog
🐱 cat
🐻 bear
🦁 lion
🐝 bee
🦋 butterfly`),
  g('Things and places', `
🎉 party popper celebrate
🎊 confetti
🎈 balloon
🎁 gift present
🎓 graduation cap school
📚 books study
✏️ pencil
💻 laptop computer
📱 phone
📸 camera photo
🎬 film movie clapper
🎮 game controller
🏀 basketball
⚽ soccer football
🏈 american football
⚾ baseball
🎾 tennis
🏒 hockey
⛷️ ski
🚀 rocket launch
✈️ plane travel
🚗 car
🏠 house home
🌃 city night
🗽 new york statue liberty
🏟️ stadium
🎡 ferris wheel fair`),
]

export function searchEmojis(q: string): [string, string][] {
  const t = q.trim().toLowerCase()
  const all = EMOJI_GROUPS.flatMap(x => x.items)
  if (!t) return all
  return all.filter(([e, w]) => e === t || w.split(' ').some(x => x.startsWith(t)) || w.includes(t))
}
