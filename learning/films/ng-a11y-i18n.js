LabFilm.kit("ng-a11y-i18n", `
# ng-a11y-i18n | 📞 | My brother nodded / on the telephone
@title 📞 🙂
- You ask your brother on the phone: will you help me? He nods. And you hear nothing. {hop 2}
@place 1 | 🎧 A tester | +🔘 The button | +🛒 The cart
- At home, a tester puts on her headphones. She's blind, and she has tested pages for twenty years. {hot 1}
- A program reads the shop to her. She finds the button, and presses it. {show 2} {1>2 press}
- Silence. She presses again. Silence. And once more. {show 3} {bubble 1 Hello?}
@scene office | Meera, CTO ; Pooja, developer
- QuickCart's team is on the call. On their screen, everything's fine. {table 💻}
Meera: But it works! The little number goes up. {sign 🛒 1, 2, 3}
- Then they hear the tester, very calm. I wanted one pair of headphones. Now I have three. {sign 🎧🎧🎧 In her cart} {shake meera}
- You showed me something, she says. You didn't say it. {dark}
@decide The cart changes, and she can't see it | 🛒
- Now you. What should the page do?
A Make the number bigger = She hears exactly what she heard before: nothing. C is better: say it aloud.
B Jump to the cart each time = Then she loses her place on the page. C is better: say it, and let her stay.
C* Say it in one sentence = Good choice! Her program reads it aloud, and she stays where she is.
@map a 🔘 Button > b 🗄️ Server > c 📝 Sentence > d 🔊 Her program
- The server says yes. Then the page writes one short sentence. {a>b add} {b>c yes}
- Her program waits for exactly that place, and reads it to her. {c>d Items: 1} {ok d}
@stall
j: So the shop did answer her. It nodded!
p: Like my brother on the phone. I ask, he nods, and I ask again. {table 📞🙂}
@scene office | Simran, designer ; Meera, CTO
- The next call, with the same tester. She presses once. {table 💻}
- And everybody hears it: added to cart. Items in cart: 1. {sign 🔊 Items in cart: 1}
Meera: I've never been so happy about one pair of headphones! {hop meera}
- {rule Don't only show it. | Say it, too.}
@lesson 📞 | Show it, and say it. | Ask people who listen. | Don't nod. Say yes!
r: What the screen shows, the page must also say.
j: And ask the people who use it that way every day.
p: My brother says yes now. He still doesn't help me! {hop thing}
- On the page, she wants to choose her country, and one small box closes the shop.
`);
