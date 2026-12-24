LabFilm.kit("ng-ssr", `
# ng-ssr | 🪛 | The cupboard / in a flat box
@title 📦 🪛
- You buy a cupboard. A flat box comes, with a lot of screws. And where do your shirts sleep tonight? {hop 2}
@scene station | Radha, customer
- Radha's train comes soon. She only wants to buy the headphones. {table 📱🎧}
Radha: The page is empty. All right, I'll wait. {sign ⬜ An empty page}
Radha: There's the button! {clear} {hop radha}
- Her thumb comes down, and the whole page jumps. {shake radha}
Radha: No, not the wish list! Come back, button! {look radha}
@time 0.9 s ⬜ Empty page | +4.3 s 📋 The text | +5.8 s 🎧 The photo
- What did we send her? An empty page, and a lot of code. {hot 1}
- Her phone had to build the shop alone. That takes time. {show 2}
- After nearly six seconds, the photo pushes everything down. {show 3} {shake 3}
@scene office | Seema, CFO ; Pooja, developer
Seema: On my laptop, it's quick. {table 💻}
Pooja: Your laptop is good at building cupboards. Her phone isn't. {sign 📦 Build it yourself}
Seema: Then let's build it for her. But not for every page. Servers cost money! {look seema}
@decide Raju's cart: who builds this page? | 🛒
- Now you. The cart shows Raju's name, and what he wants to buy. Where do you build it?
A* On his own phone = Good choice! It's only for him, and nobody else ever gets it.
B On the server, with a copy = Then the next visitor reads: Hi, Raju! A is better: on his own phone.
C Once, for everybody = But no two people have the same cart. A is better: on his own phone.
@place 1 | 🏠 Home page | +🎧 Product | +🛒 Cart
- So each page gets its own way. The home page is ready before anybody comes. {bubble 1 Ready}
- The server builds the product, and the cart waits for your phone. {show 2 3} {bubble 2 Fresh}
@scene station | Radha, customer
- Six weeks later. The same platform, the same phone. {table 📱🎧}
Radha: The photo is there. And the button stays where it is! {sign 🎧 2.2 seconds} {hop radha}
- {rule Send a real page first. | Then wake up its buttons.}
@lesson 🪛 | Send a real page first. | Choose for each page. | Ready, please!
r: Send people something real, not a box of parts.
j: And choose for each page who builds it.
p: My cupboard stands! Only the door opens to the wall. {hop thing}
- On the page, a shopper named Sonu opens the shop, and it says hello to Raju.
`);
