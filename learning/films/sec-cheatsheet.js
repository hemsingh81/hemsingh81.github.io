LabFilm.kit("sec-cheatsheet", `
# sec-cheatsheet | 🥖 | The night baker / with a borrowed key
@title 🥖 🔑
- The baker comes while you sleep. Whose key does he use? {hop 2}
@compare 🧑 Somebody is there | 🌙 Nobody is there
- A merchant opens the app, and signs in. There's a person. {left A merchant} {left Signs in, with a proof}
- The payout job runs at night. No person, no screen. {right The payout job} {right No person, no screen}
- Both need a key. But not the same one. {hot right}
@scene office | Amit, backend developer ; Vivek, identity engineer
- Ten minutes before the design review. {sign ⏱️ 10 minutes left}
Amit: The payout job needs a way in. Can it take my password?
Vivek: And when you change your password?
Amit: Then the job stands outside. And no shop gets its money! {dark}
@decide The payout job needs a way in | 🌙
- Now you. The job runs on Azure, at night, alone. How does it sign in?
A With a password in a file = Files get copied, and nobody notices. B is better: there's no password to lose.
B* With its own managed identity = Good choice! Azure looks after this identity. There's no password to store.
C Somebody gets up every night = Safe, but very tired. B is better: the job signs in as itself.
@stall
p: My night baker has his own key. If he leaves, I cancel only that one. {table 🥖🔑}
j: And your key?
p: That one sleeps under my pillow.
@map a 🌙 Night job > b ☁️ Azure > c 🗄️ Data
- The job asks Azure for a token. Azure knows this job. {a>b who am I?} {hot b}
- With it, the job opens only its own door. {a>c 🎟️} {ok c}
- Somebody must give each one its rights, and clean up the old ones. {cool b} {sign Rights in, old ones out}
@place +📱 Which app? | +🧑 A person? | +🤫 Keeps secrets?
- So three questions choose the key. What kind of app is it? {show 1}
- Is a person there? And can the app keep a secret? {show 2} {show 3}
- The answers show you the right key. {rule Ask who is at the door. | Then choose the key.}
@scene home night | Amit, backend developer
- In the middle of the night, the shops get their money. {sign 🪙 Payouts done}
- And Amit's phone stays quiet. {look amit}
@lesson 🥖 | Is a person there? | Can it keep a secret? | Everyone has their own key
r: First ask if a person is there.
j: Then ask if it can keep a secret.
p: And the baker? He has his own key, and I have my sleep! {hop thing}
- On the page, every kind of app has one row. Find yours before the review starts.
`);
