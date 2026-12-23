LabFilm.kit("sec-cheatsheet", `
# sec-cheatsheet | 🥖 | The night baker / with a borrowed key
@title 🥖 🔑
- The baker comes at night. Whose key does he use? Yours, or his own? {hop 2}
@stall
r: At VaultPay, a small program pays the shops every night. {sign 🌙 Payout job}
r: It must open a locked door. But no person sits at the screen. {sign 🌙 Nobody at the screen}
j: Easy. Give it my password!
r: Then one day you change your password, and nobody gets paid.
p: My night baker has his own key. If he leaves, I cancel only that one. {table 🥖🔑}
@place +📱 Which app? | +🧑 A person? | +🤫 Keeps secrets?
- First: what kind of app is it? A website, a phone, a program? {show 1}
- Second: is a person there to sign in? {show 2}
- Third: can this app keep a secret? A page in a browser can't. {show 3}
@map a 🧑 Person > b 📱 App ; c 🌙 Night job > d 🗄️ Data
- A person signs in, and the app gets a short code. It swaps the code for a key. {a>b short code} {hot b}
- The night job has no person. So it signs in as itself. {c>d its own name} {ok d}
@decide The payout job needs a way in | 🌙
- Now you. The job runs on Azure, at night, alone. How does it sign in?
A With somebody's password = It works until that person leaves. C is better: the job has its own name.
B With a secret in a file = Files get copied, and secrets run out. C is better: there's no secret to lose.
C* With its own managed identity = Good choice! Azure looks after this identity. There's no password to store.
@compare 🔑 Its own identity | 🧾 It costs
- Nothing to hide, and you can take back one key alone. {left No password to store} {left Easy to take back}
- But you must give each one its rights, and clean up old ones. {right Rights for each one} {right Clean up old ones}
- Ask who is at the door. Then choose the key. {rule Ask who is at the door. | Then choose the key.}
@lesson 🥖 | Is a person there? | Can it keep a secret? | Everyone has their own key
r: First ask if a person is there.
j: Then ask if it can keep a secret. And my password stays with me!
p: Good. The baker has his own key, and I can sleep! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
