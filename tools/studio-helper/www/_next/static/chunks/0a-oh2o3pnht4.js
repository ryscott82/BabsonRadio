(()=>{"use strict";(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,90457,a=>{var b=a.i(43476),c=a.i(71645),d=a.i(18566),e=a.i(83642),f=a.i(4770),g=a.i(59860),h=a.i(54429);let i=(a,b)=>({name:a,items:b.trim().split(/\n/).map(a=>{let[b,...c]=a.trim().split(" ");return[b,c.join(" ")]})}),j=[i("Babson Radio",`
:br: beaver babson radio logo
:pgh-bridge: pittsburgh bridge
:pgh-helmet: pittsburgh helmet football
:pgh-stadium: pittsburgh stadium
:pgh-heart: pittsburgh heart
:pgh-pirate: pittsburgh pirate`),i("Music",`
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
💃 dance woman salsa`),i("Faces",`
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
👽 alien`),i("Hands and people",`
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
🫡 salute`),i("Hearts and symbols",`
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
🥇 gold medal first`),i("Nature and food",`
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
🦋 butterfly`),i("Things and places",`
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
🎡 ferris wheel fair`)];function k(a){let b=a.trim().toLowerCase(),c=j.flatMap(a=>a.items);return b?c.filter(([a,c])=>a===b||c.split(" ").some(a=>a.startsWith(b))||c.includes(b)):c}function l({value:a,onChange:d,max:e=8}){let[f,g]=(0,c.useState)(!1),[i,m]=(0,c.useState)(""),n=a.length>=e,o=(c,e)=>(0,b.jsx)("button",{type:"button",title:e,"aria-label":`Add ${e.split(" ")[0]}`,disabled:n||a.includes(c),onClick:()=>{n||a.includes(c)||d([...a,c])},className:"w-11 h-11 rounded-lg text-2xl flex items-center justify-center hover:outline hover:outline-1 disabled:opacity-30",children:(0,b.jsx)(h.f,{e:c,size:"1.6rem"})},c);return(0,b.jsxs)("div",{className:"space-y-2",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[a.map(c=>(0,b.jsxs)("span",{className:"ops-card inline-flex items-center gap-1 pl-2 pr-1 min-h-11 text-2xl",children:[(0,b.jsx)(h.f,{e:c,size:"1.5rem"}),(0,b.jsx)("button",{type:"button","aria-label":"Remove",className:"w-8 h-8 text-base opacity-70 hover:opacity-100",onClick:()=>d(a.filter(a=>a!==c)),children:"×"})]},c)),(0,b.jsx)("button",{type:"button",className:"ops-btn min-h-11 px-4","aria-expanded":f,onClick:()=>g(a=>!a),children:f?"Done":n?`${e} of ${e} picked`:"Add emojis"})]}),f&&(0,b.jsxs)("div",{className:"ops-card p-3 space-y-2",children:[(0,b.jsx)("input",{className:"w-full min-h-11 px-3",placeholder:"Search: guitar, fire, pittsburgh…",value:i,onChange:a=>m(a.target.value),"aria-label":"Search emojis"}),(0,b.jsx)("div",{className:"max-h-72 overflow-y-auto space-y-2",children:i.trim()?(0,b.jsxs)("div",{className:"flex flex-wrap",children:[k(i).map(([a,b])=>o(a,b)),0===k(i).length&&(0,b.jsx)("p",{className:"text-sm opacity-80 p-2",children:"Nothing matches. You can also paste any emoji in the box below."})]}):j.map(a=>(0,b.jsxs)("div",{children:[(0,b.jsx)("p",{className:"text-sm opacity-80",children:a.name}),(0,b.jsx)("div",{className:"flex flex-wrap",children:a.items.map(([a,b])=>o(a,b))})]},a.name))})]})]})}var m=a.i(60703);let n=a=>a.split(",").map(a=>a.trim()).filter(Boolean),o="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-text focus:outline-none w-full",p="block text-xs text-br-dk-sub mb-1 font-display tracking-widest";a.s(["default",0,function(){let{user:a,isAdmin:h,loading:i}=(0,e.useAuth)(),j=(0,d.useRouter)(),[k,q]=(0,c.useState)(null),[r,s]=(0,c.useState)(""),[t,u]=(0,c.useState)(""),[v,w]=(0,c.useState)(!1);if((0,c.useEffect)(()=>{i||a&&h||j.replace("/")},[i,a,h,j]),(0,c.useEffect)(()=>{a&&h&&(0,f.j)("/api/admin/easter-eggs").then(a=>q(a.eggs)).catch(a=>s(a instanceof Error?a.message:"Could not load."))},[a,h]),!a||!h||!k)return null;let x=(a,b)=>q(k.map((c,d)=>d===a?{...c,...b}:c));return(0,b.jsxs)("div",{className:"px-5 lg:px-8 py-8 space-y-6",children:[(0,b.jsxs)("div",{className:"flex items-center gap-4",children:[(0,b.jsx)("h1",{className:"font-display text-br-dk-text text-3xl tracking-[0.1em] shrink-0",children:"Easter eggs"}),(0,b.jsx)("div",{className:"flex-1 h-px bg-br-dk-border"})]}),(0,b.jsx)("p",{className:"text-sm text-br-dk-sub",children:"While a matching song, artist or show is on, the reaction row switches to your emojis. Matches are plain words, not case sensitive. First matching rule wins."}),k.map((a,c)=>(0,b.jsxs)("section",{className:"sk-raised rounded-xl p-4 space-y-3",children:[(0,b.jsxs)("div",{className:"flex items-center gap-3",children:[(0,b.jsx)("input",{className:o,value:a.name,onChange:a=>x(c,{name:a.target.value}),"aria-label":"Name"}),(0,b.jsxs)("label",{className:"flex items-center gap-2 text-xs text-br-dk-sub shrink-0",children:[(0,b.jsx)("input",{type:"checkbox",checked:a.enabled,onChange:a=>x(c,{enabled:a.target.checked})})," On"]})]}),(0,b.jsxs)("div",{className:"grid sm:grid-cols-3 gap-3",children:[(0,b.jsxs)("label",{children:[(0,b.jsx)("span",{className:p,children:"Artist contains"}),(0,b.jsx)("input",{className:o,defaultValue:a.artist.join(", "),onBlur:a=>x(c,{artist:n(a.target.value.toLowerCase())}),placeholder:"mac miller"})]}),(0,b.jsxs)("label",{children:[(0,b.jsx)("span",{className:p,children:"Song contains"}),(0,b.jsx)("input",{className:o,defaultValue:a.title.join(", "),onBlur:a=>x(c,{title:n(a.target.value.toLowerCase())})})]}),(0,b.jsxs)("label",{children:[(0,b.jsx)("span",{className:p,children:"Show contains"}),(0,b.jsx)("input",{className:o,defaultValue:a.show.join(", "),onBlur:a=>x(c,{show:n(a.target.value.toLowerCase())})})]})]}),(0,b.jsxs)("div",{className:"space-y-1",children:[(0,b.jsx)("span",{className:p,children:"Emojis (up to 8)"}),(0,b.jsx)(l,{value:a.emojis,onChange:a=>x(c,{emojis:a})})]}),(0,b.jsxs)("label",{className:"block",children:[(0,b.jsx)("span",{className:p,children:"Or paste emojis here, separated by spaces"}),(0,b.jsx)("input",{className:o,defaultValue:a.emojis.join(" "),onBlur:a=>x(c,{emojis:a.target.value.split(/\s+/).filter(Boolean).slice(0,8)})},a.emojis.join(" "))]}),(0,b.jsxs)("div",{className:"flex gap-4 text-xs",children:[(0,b.jsx)("button",{type:"button",className:"text-br-dk-sub underline",onClick:()=>x(c,{emojis:[...g._]}),children:"Use Pittsburgh set"}),(0,b.jsx)("button",{type:"button",className:"text-br-dk-sub underline",onClick:()=>x(c,{emojis:[":br:","🔥","❤️","🤘"]}),children:"Use beaver set"}),(0,b.jsx)("button",{type:"button",className:"text-br-dk-sub hover:text-br-red ml-auto",onClick:()=>q(k.filter((a,b)=>b!==c)),children:"Delete"})]})]},a.id)),(0,b.jsx)("button",{type:"button",className:"sk-key rounded-lg px-4 py-2 text-xs font-display tracking-widest text-br-dk-text",onClick:()=>q([...k,{id:`egg-${Date.now().toString(36)}`,name:"New easter egg",enabled:!0,artist:[],title:[],show:[],emojis:["🎉","🔥","❤️","🤘"]}]),children:"Add easter egg"}),(0,b.jsx)(m._,{children:r}),t&&(0,b.jsx)("p",{className:"text-sm text-br-gold",children:t}),(0,b.jsx)(m.a,{busy:v,onClick:async function(){w(!0),s(""),u("");try{let a=await (0,f.k)("/api/admin/easter-eggs",{eggs:k});q(a.eggs),u("Saved. Takes about a minute to show everywhere.")}catch(a){s(a instanceof Error?a.message:"Could not save.")}w(!1)},children:"Save"})]})}],90457)},54429,a=>{var b=a.i(43476),c=a.i(31404);let d=[["❤️",[221,46,68]],["🧡",[244,144,12]],["💛",[253,203,88]],["💚",[119,178,85]],["💙",[85,172,238]],["💜",[170,142,214]],["🤎",[193,105,79]],["🩷",[244,166,192]],["🩵",[141,220,234]]],e=new Set(["bridge","helmet","stadium","heart"]);a.s(["f",0,function({e:a,size:f}){let{main:g}=(0,c.R)();return("❤️"===a||"❤"===a)&&/^#[0-9a-f]{6}$/i.test(g)?(0,b.jsx)(b.Fragment,{children:function(a){let b=parseInt(a.slice(1),16),c=b>>16,e=b>>8&255,f=255&b,g=d[0][0],h=1/0;for(let[a,[b,i,j]]of d){let d=(c+b)/2,k=(2+d/256)*(c-b)**2+4*(e-i)**2+(2+(255-d)/256)*(f-j)**2;k<h&&(h=k,g=a)}return g}(g)}):":br:"===a?(0,b.jsx)("img",{src:"/beaver.png",alt:"",draggable:!1,style:{height:f??"1.25em",width:"auto",display:"inline-block"}}):/^:pgh-[a-z]+:$/.test(a)?(0,b.jsx)("img",{src:`/pgh/${a.slice(5,-1)}.${e.has(a.slice(5,-1))?"png":"svg"}`,alt:"",draggable:!1,style:{height:f??"1.25em",width:"auto",display:"inline-block"}}):(0,b.jsx)(b.Fragment,{children:a})}])},59860,a=>{a.s(["Q",0,function(a,b){if(!b)return null;let c=(b.artist??"").toLowerCase(),d=(b.title??"").toLowerCase(),e=(b.showTitle??"").toLowerCase();for(let b of a){let a=(a,b)=>a.length>0&&!!b&&a.some(a=>b.includes(a));if(a(b.artist,c)||a(b.title,d)||a(b.show,e))return b.emojis}return null},"_",0,[":pgh-bridge:",":pgh-helmet:",":pgh-stadium:",":pgh-heart:"]])}]);})()