// Translate known legacy automated messages without modifying stored conversations.
const previousReplies = new Map(Object.entries({
  "Hi! Puwede kitang tulungan sa checkout, order tracking, reviews o pag-request ng agent.": "Hi! I can help with checkout, order tracking, reviews or a human agent.",
  "Kumusta! Makakatulong ako sa pagbili, pagsubaybay ng order, o paghingi ng tulong sa tao.": "Hi! I can help with checkout, order tracking, reviews or a human agent.",
  "Pili ng listing, tap View details & checkout, then choose on-site o Facebook.": "Choose a listing, open View details & checkout, then select on-site checkout or Facebook.",
  "Piliin ang produkto, buksan ang View details & checkout at pumili ng paraan ng pag-order.": "Choose a listing, open View details & checkout, then select on-site checkout or Facebook.",
  "Send mo ang ORD- code dito sa checkout browser. Other device o lumang order? Ask an agent.": "Send your ORD- code from the browser used at checkout. For older orders or a different device, ask an agent.",
  "Ipadala ang ORD- code sa browser na ginamit sa pagbili. Kung lumang order o ibang gamit, humingi ng tulong sa tao.": "Send your ORD- code from the browser used at checkout. For older orders or a different device, ask an agent.",
  "GCash at MariBank ang options. Agent lang ang puwedeng mag-verify ng payment. Never send OTPs or passwords.": "Checkout offers GCash and MariBank. Only a human can verify payment. Never share OTPs or passwords.",
  "May GCash at MariBank sa pagbabayad. Tao lang ang makapagpapatunay ng bayad. Huwag magbigay ng OTP o password.": "Checkout offers GCash and MariBank. Only a human can verify payment. Never share OTPs or passwords.",
  "Kapag completed na, go to Reviews → Write a Vouch sa checkout device.": "Use Reviews → Write a Vouch on the checkout device after completion.",
  "Kapag tapos na ang order, piliin ang Reviews → Write a Vouch sa ginamit na aparato.": "Use Reviews → Write a Vouch on the checkout device after completion.",
  "Check Browse listings para sa stock at prices. Puwede ring mag-search gamit ang item ID.": "Check Browse listings for current availability and prices. Use the category filters or search by item ID.",
  "Tingnan sa Browse listings ang presyo at mga mabibili. Pumili ng kategorya o hanapin ang ID.": "Check Browse listings for current availability and prices. Use the category filters or search by item ID.",
  "Na-request ko na ang human support. Huwag mag-send ng password o OTP.": "I’ve requested human support. Please keep private credentials out of chat.",
  "Humingi na ako ng tulong sa isang tao. Huwag magpadala ng password o OTP.": "I’ve requested human support. Please keep private credentials out of chat.",
  "Human support requested. / Na-request na ang tulong ng agent.": "Human support requested."
}))

export function chatText({actor,body}) {
  if(actor==='system' && body?.startsWith('Unable to verify this order. Use the checkout browser or ask an agent. / '))
    return 'Unable to verify this order. Use the checkout browser or ask an agent.'
  if(actor==='assistant'||actor==='system')return previousReplies.get(body)??body
  return body
}
