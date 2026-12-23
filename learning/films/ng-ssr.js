LabFilm.kit("ng-ssr", `
# ng-ssr | 🪛 | The cupboard / in a flat box
@title 📦 🪛
- You buy a cupboard. You get a flat box, and a lot of screws. {hop 2}
@stall
r: Somebody sent a link to our product. The preview was empty. And cheap phones waited long. {sign 🔗 Empty preview}
j: Those phones are too slow!
r: Half right. We sent them an empty page, and a lot of work. {sign Empty page + much work}
p: I bought a cupboard. A flat box came. My shirts are still on the chair! {table 📦🪛👕}
@map a 🗄️ Server > b 📱 Phone > c 📄 Page
- The old way: the server sends an empty page, and all the code. {a>b empty + code}
- The phone must build everything itself. On a cheap phone, that's slow. {b>c building…} {shake b}
@map a 🗄️ Server > b 📱 Phone > c 👆 Buttons
- The new way: the server builds the page, and sends it ready. {a>b ready page} {sign Server-side rendering}
- You can read at once. Then the code comes, and the buttons wake up. {a>b code} {b>c wake up} {sign Hydration: buttons wake up}
- And link previews find real words on the page. {ok b}
@decide The page: my orders | 🧾
- Now you. This page shows the orders of one customer. Where do you build it?
A Once, for everybody = Then other people could see her orders. C is better: only in her browser.
B On the server, and keep it = A kept page could go to the next person. C is better: only in her browser.
C* In her own browser = Good choice! Private things are built only for her, and nobody else gets them.
@place 📖 Help page | 🏷️ Product | 🔐 My orders
- So choose for each page. Help rarely changes. Build it before anybody comes. {bubble 1 Built before}
- Products change often, so the server builds them fresh. Private pages wait for the browser. {bubble 2 On the server} {bubble 3 In the browser}
- One price: server and browser must draw the same thing. {rule Choose for each page | where it's built.}
@lesson 🪛 | Send something real first. | Private pages in the browser. | Ready, please!
r: Send people something real first.
j: And I choose for each page where it's built.
p: My cupboard is ready now. Only the door opens to the wall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
