LabFilm.kit("ng-templates", `
# ng-templates | 👔 | My shirt came back / without sleeves
@title 👔 ✂️
- You lend a friend your shirt. It comes back shorter. {hop 2}
@stall
r: Our shop had a filter: show me things under 100. A tester pressed Reset. Nothing happened. {sign 🔎 Under 100}
r: She loaded the page again. It still started with under 100. {sign Reset does nothing}
j: The Reset button is broken!
p: I gave my cousin a shirt. He was warm, so he cut the sleeves off. My shirt! {table 👔✂️}
@map a 🧑 Parent > b 🧩 Filter box
- A page has parts inside parts. The parent gives the filter box its values. {a>b here, please}
- But it gave the real thing, not a copy. And the box changed it. {hot b} {sign Changed inside the box}
- So the start values were changed too. Reset went back to the wrong thing. {no a}
@map a 🧑 Parent > b 🧩 Filter box > c 📣 Message > a
- The good way has two directions. Values go down. {a>b under 100}
- And a wish goes up: please change this. Then the parent does it. {b>c please change} {hot c} {sign Values down, wishes up}
@decide The plus button in the cart | ➕
- Now you. A small part shows how many you buy. Somebody clicks plus. What does the part do?
A Change the parent's number = Then the number changes, and the parent doesn't know why. C is better: tell the parent.
B Keep its own number = Then two numbers live on one page, and soon they're different. C is better: tell the parent.
C* Tell the parent = Good choice! One owner changes the number, and everybody shows the same.
@compare 👔 One owner | 🧾 It costs
- With one owner, you always know who changed a value. {left One place to look} {left Reset works again}
- The price: one more message, and a new copy for each change. {right One more message} {right A new copy each time}
- It's good manners, really. {rule Don't change what you're given. | Ask the owner.}
@lesson 👔 | Values go down. | Wishes go up to the owner. | Hands off my shirt
r: Values go down, wishes go up.
j: And I never change a thing that somebody gave me.
p: My cousin asks first now. Yesterday he asked for my trousers! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
