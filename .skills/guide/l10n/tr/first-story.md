<!-- source: 97efc1a7d132 -->
# İlk hikâyeniz

Bu, boş bir Roleplay'den çalışan bir hikâyeye giden en kısa yol ile hiçbir şeyin sizi şaşırtmaması için kendiliğinden olanların listesidir. Önce bir model bağlantısına ihtiyacınız var: bkz. [[vertep:models]].

## Adımlar

1. **Bir karakter seçin.** İlk sohbetinize kadar Home'da hazır bir karakter olan Dzvinka ve bir **Start chat** düğmesi görünür. Henüz bir model bağlı değilse önce üstteki **Connect a model** düğmesine basın; model bağlandığında istek kendiliğinden kaybolur. Başka biriyle oynamak için aşağıdaki üç yoldan birini kullanın: **Import card** (PNG veya JSON dosyası), **Find one in the Marketplace** veya **Create your own**. Getirdiğiniz ya da oluşturduğunuz kart Home'da Dzvinka'nın yerini alır. İlk sohbetten sonra Home o sohbeti ve kütüphanenizi gösterir, **Add to Home** satırında diğer bloklar bulunur; gösterecek bir şeyi olanlar kendiliğinden gelir. Bkz. [[characters]].
2. **Kaydedin.** Kart düzenleyici, en alttaki büyük "Save changes" düğmesine basana kadar düzenlemeleri bir taslakta tutar.
3. **Bir persona seçin** (oynadığınız kişi) Personas bölümünde ya da varsayılanı koruyun. "Use this persona" onu varsayılanınız yapar.
4. **Bir sohbet başlatın.** Kartta "New chat"e basın. Personanız hâlâ "You" iken adım önce "What is your name in the story?" diye sorar (boş bırakabilirsiniz). **Start**'a basın: sohbet, kartın ilk mesajıyla açılır. Preset ve ajanlar **Style of replies** altındadır.
5. **Modeli kontrol edin.** Sohbet başlığındaki hapta bir Model sekmesi vardır; orada bir model seçmek yalnızca bu sohbeti değiştirir.
6. **Yazın.** Her yanıtın altında diğer sürümler arasında gezinebilirsiniz (kaydırmalar); son sürümdeki sağ ok yenisini ister. Bir yanıtı yön vererek yeniden yapmak için "+" menüsündeki "Regenerate with a hint"i kullanın. Yanıtı yazdığınız mesaja yönlendirmek için, mesajın içinde talimatı çift köşeli parantez içine koyun, örneğin `I walk in. [[Aria is hiding a secret.]]`: model bunu sizin söylediğiniz bir şey olarak değil, bir sahne yönergesi olarak okur ("+" menüsündeki "Stage direction" parantezleri sizin yerinize yazar). Bir mesajdaki "More" düğmesi düzenleme, çatal, istem önizlemesi ve daha fazlasını sunar.

## Kendiliğinden çalışanlar

Sohbette yanıtlar olduğunda, arka plan yardımcıları çalışır; her birinin kendi model çağrıları vardır:

- Dashboard her yanıttan sonra sahneyi okur ([[dashboard]]).
- Litopys bir sahne kapandığında bir bölüm yazar ([[litopys]]).
- World DM, en düşük etkin düzeyinde (Chronicler), bu sohbet için bir kitaba insanları ve yerleri kaydeder ([[world-dm]]).
- Soul'u olmayan bir karta otomatik olarak bir tane önerilir ([[soul]]).

Bu işlerin başarısızlıkları Inbox'ta listelenir.

## Model küçük, yavaş veya çağrı başına ücretliyse

En ucuz tasarruflar, sırayla:

1. Dashboard'un "Settings"inde modu "Manual" yapın (o zaman yalnızca Refresh'e bastığınızda güncellenir) veya "Sensor model" olarak küçük bir model seçin.
2. Library'nin "Litopys settings"inde "Memory size"ı düşürün ya da "Chapters and facts"i kapatın.
3. World sayfasında "Off" düzeyini seçin (sahne yeni bir yer adlandırdığında yine küçük bir çağrı yapar) ya da ucuz bir "DM model (all chats)" seçin.
4. Dashboard ayarlarında "Rate characters automatically"i kapatın.
5. Canvas'ta Prompt panosu, sonraki isteğin her parçasını token'larıyla gösterir ve tek bir sohbet için parçaları kapatmanızı sağlar.

Uzayıp giden bir hikâyenin kendi önlemleri gerekir: bkz. [[long-chats]].

Küçük bağlam pencereli ücretsiz modeller, Manual bir dashboard ve Compact bir bellekle en iyi sonucu verir.

## Sonraki

[[memory]] bellek türlerini açıklar; [[settings]] her şeyin nerede ayarlandığını gösterir.
