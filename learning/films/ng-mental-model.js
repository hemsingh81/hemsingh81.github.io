LabFilm.kit("ng-mental-model", `
# ng-mental-model | 🩺 | The doctor / with four pictures
@title 🩺 🦵
- My knee hurts! The doctor doesn't cut. First, he looks at a picture. {hop 1}
@stall
r: A new colleague came to us on a Monday. Our shop app was one big mess. {sign Where do I start?}
j: Read all the files, from A to Z!
r: That takes weeks. First you need a picture of the whole. {sign First a picture}
p: My knee hurt. The doctor asked: is it the bone, the blood, the nerve or the skin? {table 🩺🦵}
@place 🧩 Parts | +🧰 Helpers | +🔗 Values | +📱 Page
- A running Angular app has four trees. The first one holds the parts of the screen. {sign 🌳 Four trees}
- The second holds the helpers that parts share, like the cart. {show 2}
- The third knows which value depends on which. The last is the page in the browser. {show 3} {show 4}
@map a 🐞 Problem > b 🌳 Which tree? > c 📄 Right file
- Now something is wrong. Don't open the files yet. {hot a}
- Ask first: which tree has the surprise? {a>b where?} {hot b}
- Then you open one file, not all of them. {b>c here} {ok c}
@decide One cart is empty, one is full | 🛒
- Now you. Two parts of the page show different carts. Which tree do you look at first?
A The page in the browser = It only shows what it's given. B is better: the helpers.
B* The shared helpers = Good choice! Perhaps there are two carts, and each part has its own.
C All four, file by file = That takes the whole day. B is better: start where sharing happens.
@compare 🧰 All in one box | 🧾 It costs
- Angular is a whole box of tools, and they fit together. {left All tools fit} {left One version for all}
- The price: there's more to learn, and you upgrade all of it together. {right More to learn} {right Upgrade it together}
- For every problem, begin like this. {rule First ask: which tree? | Then open the code.}
@lesson 🩺 | Picture the four trees. | Ask which one has the surprise. | Where does it hurt?
r: Keep the four trees in your head.
j: And I ask which one has the surprise, before I open a file.
p: It was my shoe, by the way. A small stone. The doctor laughed a lot! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
