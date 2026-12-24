LabFilm.kit("ng-templates", `
# ng-templates | 👔 | My shirt came back / without sleeves
@title 👔 ✂️
- You lend a friend your shirt. It comes back shorter. {hop 2}
@scene home | Geeta, loyal customer
Geeta: Speaker number 1,340. That's the one! Add to cart. {sign 🔊 Number 1,340}
- The page goes white. And when it's back, her speaker is gone. {dark}
Geeta: Where am I? I was almost at the end! {dark off} {sign ⬆️ Far up again}
Geeta: I love you guys. But your page runs away from me. {look geeta}
@map a 🛒 Cart > b 🔊 Products > c 📱 Page
- One speaker is in the cart now. The page wants to write that on it. {a>b in the cart}
- To do this, it makes all products new. All 2,000. {hot b} {num 2,000 | new products for one tap}
- Her phone sees 2,000 strangers, and builds everything again. {b>c all new} {shake c}
@stall
p: I gave my cousin a shirt. He was warm, so he cut the sleeves off. My shirt! {table 👔✂️}
j: But it was only borrowed!
r: So were the products. The cart has to write on its own paper. {sign 🛒 Its own paper}
@decide Raju taps plus: one more kettle | ➕
- Now you. A small part shows how many he buys. What does it do?
A* It asks the cart = Good choice! The cart changes the number, and everybody shows the same.
B It keeps its own number = Raju saw 6 kettles, and his order said 5. A is better: ask the cart.
C It changes the cart's number = Then the cart doesn't know why it changed. A is better: ask the cart.
@bars New pieces on the page, for one tap | Before = 46000 = 46,000 | +After = 1 = 1
- One tap, and 46,000 small pieces are built again. {hot 1}
- Now the products stay as they are. One small sign is new. {show 2} {hot 2}
@scene home | Geeta, loyal customer
Geeta: Add to cart. And I'm still here! {sign ✅ In your cart} {hop geeta}
- You must decide for each value who owns it. That takes a minute. {rule Don't change what you borrow. | Ask the owner.}
@lesson 👔 | Every value has one owner. | The others only ask. | Hands off my shirt
r: Every value has one owner.
j: And I ask the owner. I don't change it myself.
p: My cousin asks first now. Yesterday he asked for my trousers! {hop thing}
- On the page, Raju looks for his sixth kettle, and you find out why.
`);
