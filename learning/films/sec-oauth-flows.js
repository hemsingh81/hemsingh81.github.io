LabFilm.kit("sec-oauth-flows", `
# sec-oauth-flows | 🏊 | Leave your gold / in the pool locker
@title 🏊 💍
- You go swimming. Where is your gold ring now? {hop 2}
@stall
r: The boss showed our website to a big customer. {sign 🖥️ The big demo}
r: Each time he loaded the page again, he had to sign in again. {sign 🔄 Sign in again. And again.}
j: The page forgets its keys. So save them in the browser!
r: They were there before. Any script on the page could read them. {sign 👀 Any script can read them}
p: At the pool, I put my ring in a locker. I swim with a wristband only. {table 💍🔐}
@place 🌐 The page | 🧩 Scripts | 🔑 Tokens
- A page runs many scripts. Some come from other companies. {hot 2}
- So a key on the page lies open, like gold on a towel. {no 3}
@map a 🌐 Browser > b 🔐 Our server > c 🧾 Invoices
- So do it like the pool. Put a small server next to the website. {hot b}
- It signs you in, and keeps the keys. We call them tokens. {ok b} {sign The tokens stay here}
- The browser gets only a cookie. Scripts on the page can't read it. {b>a 🍪 cookie}
- You ask for an invoice. The server adds the token, and passes it on. {a>b 🍪} {b>c with token}
@decide The page forgets who you are | 🔄
- Now you. People must sign in again after each reload. What do you do?
A Save the tokens in the browser = Then any script on the page can read them. B is better: they stay on the server.
B* A small server keeps the tokens = Good choice! The cookie survives the reload, and the tokens are never on the page.
C Leave it, safe is safe = It's safe, but people run away. B is better: it's safe and easy.
@compare 🔐 With the locker | 🧾 It costs
- Tokens are never on the page, and people stay signed in. {left No tokens on the page} {left People stay signed in}
- But you run one more server. And the cookie needs protection too. {right One more server} {right Protect the cookie}
- Tokens stay on the server. The browser gets a cookie. {rule Tokens stay on the server. | The browser gets a cookie.}
@lesson 🏊 | Keep the tokens on a server. | Give the browser only a cookie. | The gold stays in the locker
r: Keep the tokens off the page.
j: The browser swims with a wristband only.
p: And my ring? Still in the locker. My wife is happy! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
