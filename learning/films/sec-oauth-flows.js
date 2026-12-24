LabFilm.kit("sec-oauth-flows", `
# sec-oauth-flows | 🚗 | Park my car, please. / Here's my house key!
@title 🚗 🔑 🏠
- A man parks your car. Do you also give him the key to your house? {hop 3}
@scene office | Pooja, mobile lead ; Vivek, identity engineer ; Sanjay, head of security
- Monday, 09:15. Sign-in is safer now. It asks for a second proof. {sign ✅ Two proofs, not one}
Pooja: Nobody gets into our app! It says "wrong password", to everybody. {shake pooja}
Vivek: But the passwords are right. {look vivek}
- Somebody asks: can we leave the app out, only until the next release? {sign Just this once?}
Sanjay: No. That's an open door, with a sign on it. {dark}
@map a 🧑 Merchant > b 📱 App > c 🛂 Sign-in
- Look at the way in. The app takes your password, and carries it. {a>b password} {b>c password}
- Now the service asks for a second proof. The app can't show that question. {c>b second proof?} {no b}
- And all these years, the app saw every password. {cool c} {hot b}
@stall
r: For parking, some cars have a second key. It starts the car, and no more. {table 🚗🔑}
p: So nobody sits in my kitchen when I come home. Very good!
@decide How do people sign in to the app? | 📱
- Now you. Pooja needs a new way in. What do you build?
A* Open the real sign-in page = Good choice! The page asks for both proofs. The app never sees the password.
B One more field in the app = Then the app still sees the password. A is better: open the real sign-in page.
C No second proof for the app = Then a stolen password is enough. A is better: open the real sign-in page.
@place +🌐 The real page | +🔐 Two proofs | +🎟️ A small key
- The phone opens the real sign-in page. There you show both proofs. {show 1} {show 2}
- The app gets only a small key, called a token. {show 3} {ok 3}
- You can take it back at any time. {rule Your password goes to the door, | never to the app.}
@scene desk | Pooja, mobile lead ; Sanjay, head of security
- Two sprints of work later. {sign 📱 They're back in}
Sanjay: And the price?
Pooja: My sign-in screen is gone. It was the nicest one we had. {look pooja}
@lesson 🚗 | The app never sees the password. | It gets a small key. | The house stays locked
r: The app never sees your password.
j: It gets a small key, and only for the car.
p: And my kitchen stays my kitchen! {hop thing}
- On the page, six ways in need a repair. Pooja's app is only the first.
`);
