LabFilm.kit("react-routing", `
# react-routing | 🔖 | The book without / a bookmark
@title 📖 🔖
- You read a thick book. You close it for a moment. And now every page looks the same. Where were you? {hop 2}
@stall
r: A manager looked for her videos in PulseBoard. She chose Drops only, sorted by revenue. {sign 🎛️ Drops only, by revenue}
r: She opened one video, and pressed Back. Everything was gone. The fourth time that morning. {sign 😩 Filters gone, 4 times}
j: She could write her filters down!
p: If I send you to a shop, do I say only the city? Or also the street? {table 🏙️📍}
@map a 👩 Manager > b 🔗 Address > c 📊 Table
- The address only said: videos. The filters lived inside the page, and the page forgot them. {b>c videos} {no b}
- So write the filters into the web address, too. {a>b Drops, revenue} {ok b}
- The page reads the address, and shows the same table again. {b>c Drops, revenue} {ok c}
@place 1 | ⬅️ Back | +🔄 Load again | +📤 Send a link
- Now the button Back works. {ok 1}
- She can load the page again, and nothing is lost. {show 2} {ok 2}
- And she sends the link to a friend. Both see the same numbers. {show 3} {ok 3} {bubble 3 Same table!}
@decide What belongs in the web address? | 🔗
- Now you. The page has filters, a half-written note and an open menu. What do you put into the address?
A* The filters = Good choice! They say what somebody is looking at, and you'd like to share that.
B Everything = Then the address gets long, and it shows a private note. A is better: only the filters.
C Nothing, keep it short = Then Back forgets everything again. A is better: put the filters in.
@compare 🔗 It helps | 🧾 It costs
- The address remembers for you, and Back simply works. {left Back works} {left Links show the same}
- But anybody can type into it. So check it, and have a good normal value. {right Check what's in it} {right Have a normal value}
- And hiding a page is no lock. The server decides. {rule If you'd share the view, | put it in the address.}
@lesson 🔖 | Filters belong in the address. | Check what people type there. | A bookmark for every page
r: What you'd like to share belongs in the address.
j: And I check it, because anybody can type there.
p: My bookmark is an old bus ticket. I never lose my page, only my bus! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
