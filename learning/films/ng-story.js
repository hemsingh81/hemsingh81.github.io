LabFilm.kit("ng-story", `
# ng-story | 👞 | Wedding shoes / on the football field
@title 👞 ⚽
- Beautiful shoes, for a wedding. Then somebody brings a ball. {hop 2}
@stall
r: On launch day, the shop's first website crashed. The head of money was watching. {sign 💥 Launch day}
j: So we take the newest tool, and build it again!
r: Slowly. First ask: who uses it, and for what? {sign Who uses it?}
p: At my wedding, the boys wanted to play football. Fine shoes, two steps, and I was on the grass! {table 👞⚽}
@place 🛍️ The shop | +🗂️ Staff app
- There are two apps here. The shop is for every visitor. {bubble 1 Show me, quickly!}
- The other one is for staff. It's open all day. {show 2} {bubble 2 My lists, all day}
@map a 👥 Shoppers > b 🛍️ Shop > c 🗄️ Server ; d 🧑 Staff > e 🗂️ Staff app > f 💻 Browser
- A shopper doesn't wait. So the server builds the page and sends it ready. {a>b show me} {b>c build it}
- Staff open their app once, and work in it for hours. There, the browser builds the pages. {d>e all day} {e>f build it}
- Same team, same tool, but two different choices. {hot c} {hot f}
@decide A blog with a few pages | ✍️
- Now you. A friend wants a blog. The text changes rarely. Does she need Angular?
A Yes, we know it well = You know it, but her readers must load it. B is better: something small.
B* No, something smaller = Good choice! For pages that rarely change, a simple tool is quicker and lighter.
C Yes, it's for big shops = She doesn't have a big shop. B is better: something small.
@compare 🧰 Angular brings | 🧾 It costs
- For a big app, Angular brings many parts that fit together. {left Many parts, one box} {left Good for big apps}
- The price: more to learn, and too much for a small page. {right More to learn} {right Too big for a blog}
- So don't begin with the tool. {rule First ask who uses it. | Then choose the tool.}
@lesson 👞 | Start from the problem. | Different users, other choices. | Which shoes today?
r: Start from the problem, not from the tool.
j: Different users, so different choices.
p: And I've been married for years. The shoes still have grass on them! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
