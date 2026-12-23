LabFilm.kit("az-load-balancing", `
# az-load-balancing | 📒 | The phone book / brings no pizza
@title 📒 🍕
- You're hungry. You open the phone book. It knows every pizza shop. But it brings nothing. {hop 1}
@stall
r: In Rotterdam, people said: the portal is slow. {sign Slow in Rotterdam}
r: Somebody added a service called Traffic Manager. It stayed slow. {sign Still slow}
j: But it manages traffic! It's in the name.
p: The phone book only says where to call. The boy on the bicycle brings it. {table 📒🚲}
@map a 👤 User > b 📒 Phone book ; a > c 🖥️ Server
- Traffic Manager is the phone book. You ask, and it gives an address. {a>b where?} {b>a address}
- Then you go to the server alone. It never sees your request. {a>c my page?} {hot c}
- So it can't keep pages ready, and it can't stop an attack. {no b}
@map a 👤 User > b 🚪 Front Door > c 🖥️ Server
- Azure Front Door is different. It stands near the user, all over the world. {hot b}
- Your request goes through it, so it can read it. {a>b my page?} {b>c my page?}
- It answers some pages itself, and it stops attacks. {b>a here!} {ok b}
@place 1 | 🌍 World or one? | +👀 What can it see?
- Azure has four such helpers. Two questions find the right one. {sign 4 helpers, 2 questions}
- Is it for the whole world, or for one region? {hot 1}
- Can it read the web request, or only the address on it? {show 2}
@decide A web shop with users everywhere | 🛒
- Now you. Which helper stands at the entrance?
A The phone book = It gives addresses, but it can't read a web request. B is better: worldwide, and it reads.
B* Worldwide, and reads requests = Good choice! That's Front Door. It's near the user, and it understands web pages.
C One region, and reads requests = Good for apps inside the company. But far users travel far. B is better: worldwide, and it reads.
@compare 👍 It helps | 🧾 But
- A good front door makes the start quick. {left Near the user} {left Stops attacks}
- But slow data behind it stays slow. And close the back entrance! {right Slow data stays slow} {right Lock the back entrance}
- Two questions, then choose. {rule World or one region? | Can it read the request?}
@lesson 📒 | Ask: world or one region? | Ask: what can it see? | Then choose
r: First ask: for the world, or for one region?
j: Then ask what it can see. The name alone doesn't tell you.
p: And if you're hungry, don't wait for the phone book! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
