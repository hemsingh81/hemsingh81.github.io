LabFilm.kit("net-http-resilience", `
# net-http-resilience | 📞 | Hello? Hello? / Why is it busy?
@title 📞 📞 📞
- Nobody answers. So you call again, and again. And then you wonder why it's busy! {shake 1 2 3}
@scene control night | Manoj, platform lead ; Divya, product manager
- The first evening of the busiest week. One carrier gets very slow. {sign 🐌 The carrier needs 8 seconds}
Divya: A retailer writes to me. Two drivers for one parcel! {sign 🚚🚚 for 1 parcel}
Manoj: And our booking service can't call out any more. {alarm}
Divya: Who sent the second driver?
Manoj: We did. {alarm off} {dark}
@map a 📱 App > b 📦 Booking > c 🚪 Gateway > d 🚚 Carrier
- A shopper taps once. The app gets no answer, so it tries 4 times. {a>b 4 times} {num 4 | tries}
- Each time, the booking service also tries 4 times. {b>c 4 times} {num 16 | tries}
- And the gateway does the same. {c>d 4 times} {num 64 | calls for one tap}
@stall
p: When my phone is busy, my wife calls. Then my son. Then my mother! {table 📞📞📞}
j: And then it stays busy.
p: Yes! So now, only my wife may call twice. {sign 📞 One person calls again}
@decide The carrier says: come back in 20 seconds | 📞
- Now you. Who tries again?
A Everybody, at once = Then 64 calls hit a tired carrier. B is better: one waits, and tries again.
B* Only the one next to the carrier = Good choice! It hears "20 seconds", it waits, and it tries again once.
C Nobody gives up, all wait = Then every line is full of waiting calls. B is better: one tries again, the others stop in time.
@compare 🔎 Ask twice | 🚚 Book twice
- To ask for free times twice is no problem. {left No problem}
- To book twice sends two drivers. So each booking gets its own number. {right Two drivers!} {right One number, one booking}
@scene control night | Manoj, platform lead ; Vikram, CTO
- The next evening, in a test, the carrier is slow again. {sign 🧪 8 seconds again}
Manoj: Look. Our lines stay free. {sign 📉 The lines stay free}
Vikram: And what does the shopper see?
Manoj: Sometimes only "we'll confirm by email". That's the price. {sign ✉️ We'll confirm by email}
- One tries again. The others know when to stop. {rule Only one tries again. | All others stop in time.}
@lesson 📞 | One layer tries again. | Every booking has its own number. | Let the phone rest!
r: Decide who may try again. Only one.
j: And give every booking its own number.
p: My phone is quiet now. Only my mother didn't read the rule! {hop thing}
- On the page, you draw the whole chain and count the calls of one tap.
`);
