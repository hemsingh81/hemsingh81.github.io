LabFilm.kit("az-cost", `
# az-cost | 🚌 | The cheap flat, / and the bus every day
@title 🏠 🚌 🏢
- What a cheap flat! But the work is far away. And the bus wants money, every single day. {hop 2}
@stall
r: One morning, the cloud bill was far too high. {sign The bill is far too high}
j: Then the servers are too big. Make them smaller!
r: Everybody thought so. But most of it wasn't the servers. {sign It's not the servers}
p: My cousin looked at the rent too. He forgot the bus. {table 🏠🚌}
@map a 🗄️ Data > b 📊 Reports
- The data lived in one region, in the south of the UK. {hot a}
- A new team put its reports in another region, far away. {hot b} {sign Another region}
- Every night, a full copy travelled across. And every trip costs. {a>b full copy} {a>b again}
- Of 180 thousand too much, 135 thousand was for moving data. {num 135 of 180 | thousand: moving data}
@map a 👥 Users > b 🖥️ App > c 🗄️ Data ; b > d 🌍 Far region
- So look at the arrows in your drawing, not only at the boxes. {a>b} {b>c}
- Inside one region, moving data is mostly free. {ok c}
- To another region, or out to the internet, a meter is running. {b>d meter runs} {hot d}
@decide The reports are far from the data | 📊
- Now you. What do you do about this bill?
A* Move the reports to the data = Good choice! The trip is gone, and so is its bill. The users see no difference.
B Buy smaller servers = That saves a little, but the trip still costs. A is better: move the reports to the data.
C Set a budget = A budget only warns you. It doesn't stop anything. A is better: move the reports to the data.
@compare 📐 Before building | 🧾 After building
- On paper, you move a box with a pencil. {left Move a box on paper} {left Write the cost down}
- Later it's real work. And sometimes the far region is needed, for safety. {right Moving is real work} {right Some trips are needed}
- So ask early. {rule Every arrow can have a meter. | Ask before you build.}
@lesson 🚌 | Look at the arrows. | Keep data near its readers. | Count the bus too
r: Don't only look at the boxes. Look at the arrows.
j: Keep the data near the people who read it.
p: And before you take the cheap flat, ask about the bus! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
