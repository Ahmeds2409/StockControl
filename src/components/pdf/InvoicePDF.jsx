import { Document, Page, Text, View, StyleSheet, Font, Image } from '@react-pdf/renderer'

Font.register({
  family: 'Cairo',
  src: 'https://fonts.gstatic.com/s/cairo/v28/SLXGc1nY6HkvalIhTpumxdt0UX8.woff2',
})

const LABELS = {
  en: {
    title:'INVOICE', number:'Invoice No.', date:'Date', billTo:'Bill To',
    item:'Item', qty:'Qty', price:'Unit Price', total:'Total',
    subtotal:'Subtotal', discount:'Discount', grandTotal:'Grand Total',
    currency:'EGP', company:'Omnia Gallery', tagline:'IKEA Shop — Egypt',
    thanks:'Thank you for your business',
    paid:'PAID', partial:'PARTIAL', unpaid:'UNPAID',
  },
  ar: {
    title:'فاتورة', number:'رقم الفاتورة', date:'التاريخ', billTo:'إلى',
    item:'المنتج', qty:'الكمية', price:'سعر الوحدة', total:'الإجمالي',
    subtotal:'المجموع الفرعي', discount:'الخصم', grandTotal:'الإجمالي الكلي',
    currency:'ج.م.', company:'Omnia Gallery', tagline:'متجر IKEA — مصر',
    thanks:'شكراً لتعاملكم معنا',
    paid:'مدفوع', partial:'مدفوع جزئياً', unpaid:'غير مدفوع',
  },
}

const STAMP_C = {
  paid:    { text:'#16a34a', bg:'rgba(22,163,74,0.08)',  border:'#16a34a' },
  partial: { text:'#d97706', bg:'rgba(217,119,6,0.08)',  border:'#d97706' },
  unpaid:  { text:'#dc2626', bg:'rgba(220,38,38,0.07)', border:'#dc2626' },
}

function makeS(rtl) {
  const fam = rtl ? 'Cairo' : 'Helvetica'
  const R = rtl
  return StyleSheet.create({
    page:    { padding:36, fontFamily:fam, fontSize:10, backgroundColor:'#fff' },
    header:  { flexDirection:R?'row-reverse':'row', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20, paddingBottom:14, borderBottomWidth:2, borderBottomColor:'#D4537E' },
    logoRow: { flexDirection:R?'row-reverse':'row', alignItems:'center' },
    logo:    { width:56, height:56, borderRadius:28 },
    coBlock: { marginLeft:R?0:7, marginRight:R?7:0 },
    coName:  { fontSize:14, fontWeight:'bold', color:'#D4537E' },
    coTag:   { fontSize:9, color:'#888', marginTop:2 },
    titleB:  { alignItems:R?'flex-start':'flex-end' },
    invT:    { fontSize:24, fontWeight:'bold', color:'#D4537E', letterSpacing:1 },
    invN:    { fontSize:9, color:'#999', marginTop:3 },
    meta:    { flexDirection:R?'row-reverse':'row', justifyContent:'space-between', marginBottom:18, paddingBottom:12, borderBottomWidth:.5, borderBottomColor:'#eee' },
    mL:      { fontSize:9, color:'#999', marginBottom:2 },
    mV:      { fontSize:11, color:'#222', fontWeight:'bold' },
    mS:      { fontSize:9, color:'#666', marginTop:1 },
    mR:      { textAlign:R?'left':'right' },
    tHead:   { flexDirection:R?'row-reverse':'row', backgroundColor:'#D4537E', padding:'6 8', borderRadius:4, marginBottom:1 },
    tRow:    { flexDirection:R?'row-reverse':'row', borderBottomWidth:.5, borderBottomColor:'#f0f0f0', padding:'5 8' },
    tAlt:    { backgroundColor:'#fdf0f4' },
    th:      { color:'white', fontWeight:'bold', fontSize:9 },
    td:      { color:'#333', fontSize:10 },
    cItem:   { flex:2 },
    cNum:    { flex:1, textAlign:R?'left':'right' },
    totW:    { marginTop:10, alignItems:R?'flex-start':'flex-end' },
    totRow:  { flexDirection:R?'row-reverse':'row', marginBottom:3 },
    totL:    { fontSize:10, color:'#666', minWidth:100, textAlign:R?'left':'right', paddingRight:10 },
    totV:    { fontSize:10, color:'#333', fontWeight:'bold', minWidth:80, textAlign:R?'left':'right' },
    div:     { borderTopWidth:2, borderTopColor:'#D4537E', marginVertical:4, width:180 },
    grandL:  { fontSize:11, color:'#D4537E', fontWeight:'bold', minWidth:100, textAlign:R?'left':'right', paddingRight:10 },
    grandV:  { fontSize:14, color:'#D4537E', fontWeight:'bold', minWidth:80, textAlign:R?'left':'right' },
    stamp:   { position:'absolute', bottom:70, right:R?undefined:36, left:R?36:undefined, transform:[{rotate:R?'15deg':'-15deg'}] },
    sBox:    { borderWidth:3, borderRadius:6, paddingVertical:5, paddingHorizontal:14 },
    sTxt:    { fontSize:20, fontWeight:'bold', letterSpacing:2, textAlign:'center' },
    footer:  { marginTop:22, paddingTop:10, borderTopWidth:.5, borderTopColor:'#eee', fontSize:9, color:'#aaa', textAlign:'center' },
    brand:   { fontSize:10, color:'#D4537E', fontWeight:'bold', textAlign:'center', marginBottom:2 },
  })
}

export function InvoicePDF({ invoice={}, items=[], customer={}, lang='en', paymentStatus=null, discountAmount=0, grandTotal=0 }) {
  const rtl = lang==='ar'; const L=LABELS[lang]; const S=makeS(rtl)
  const pSt = paymentStatus||invoice.payment_status||'unpaid'
  const stC = STAMP_C[pSt]||STAMP_C.unpaid; const stTxt=L[pSt]||L.unpaid
  const fmt = n=>`${L.currency} ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:2,maximumFractionDigits:2})}`
  const fmtD= d=>d?new Date(d).toLocaleDateString(rtl?'ar-EG':'en-GB'):'—'
  const lineSub=items.reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)
  const disc=discountAmount||invoice.discount_amount||0
  const total=grandTotal||invoice.grand_total||lineSub
  const gn=i=>rtl?(i.products?.name_ar||i.products?.name_en||i.name_ar||i.name_en||'—'):(i.products?.name_en||i.products?.name_ar||i.name_en||i.name_ar||'—')
  return(
    <Document>
      <Page size="A4" style={S.page}>
        <View style={S.header}>
          <View style={S.logoRow}><Image src="/logo.png" style={S.logo}/><View style={S.coBlock}><Text style={S.coName}>{L.company}</Text><Text style={S.coTag}>{L.tagline}</Text></View></View>
          <View style={S.titleB}><Text style={S.invT}>{L.title}</Text><Text style={S.invN}>{L.number} {invoice.invoice_number||invoice.so_number||'—'}</Text></View>
        </View>
        <View style={S.meta}>
          <View>
            <Text style={S.mL}>{L.billTo}</Text><Text style={S.mV}>{customer.name||'—'}</Text>
            {customer.email&&<Text style={S.mS}>{customer.email}</Text>}
            {customer.phone&&<Text style={S.mS}>{customer.phone}</Text>}
            {customer.address&&<Text style={S.mS}>{customer.address}</Text>}
          </View>
          <View style={S.mR}><Text style={S.mL}>{L.date}</Text><Text style={S.mV}>{fmtD(invoice.created_at)}</Text></View>
        </View>
        <View style={S.tHead}>
          <Text style={{...S.cItem,...S.th}}>{L.item}</Text>
          <Text style={{...S.cNum,...S.th}}>{L.qty}</Text>
          <Text style={{...S.cNum,...S.th}}>{L.price}</Text>
          <Text style={{...S.cNum,...S.th}}>{L.total}</Text>
        </View>
        {items.map((item,i)=>(
          <View key={i} style={[S.tRow,i%2===1?S.tAlt:{}]}>
            <Text style={{...S.cItem,...S.td}}>{gn(item)}</Text>
            <Text style={{...S.cNum,...S.td}}>{item.quantity}</Text>
            <Text style={{...S.cNum,...S.td}}>{fmt(item.unit_price)}</Text>
            <Text style={{...S.cNum,...S.td}}>{fmt((item.quantity||0)*(item.unit_price||0))}</Text>
          </View>
        ))}
        <View style={S.totW}>
          <View style={S.totRow}><Text style={S.totL}>{L.subtotal}:</Text><Text style={S.totV}>{fmt(lineSub)}</Text></View>
          {disc>0&&<View style={S.totRow}><Text style={S.totL}>{L.discount}:</Text><Text style={{...S.totV,color:'#d97706'}}>— {fmt(disc)}</Text></View>}
          <View style={S.div}/>
          <View style={S.totRow}><Text style={S.grandL}>{L.grandTotal}:</Text><Text style={S.grandV}>{fmt(total)}</Text></View>
        </View>
        <View style={S.stamp}><View style={[S.sBox,{borderColor:stC.border,backgroundColor:stC.bg}]}><Text style={[S.sTxt,{color:stC.text}]}>{stTxt}</Text></View></View>
        <View style={S.footer}><Text style={S.brand}>{L.company} — {L.tagline}</Text><Text>{L.thanks}</Text></View>
      </Page>
    </Document>
  )
}
