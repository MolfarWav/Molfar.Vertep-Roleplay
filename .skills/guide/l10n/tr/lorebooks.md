<!-- source: bc29defb4783 -->
# Lorebook'lar

Bir lorebook bir dünya hakkında kısa notlar tutar: yerler, insanlar, kurallar, nesneler. Her not bir **girdidir** ve modele giden isteğe yalnızca sohbetin ona ihtiyacı olduğunda katılır. Bir dünya kurmak ya da bir karakterin bir şeyi neden bildiğini görmek için bu sayfayı okuyun.

Onu yalnızca gündeme geldiklerinde önemli olan kalıcı bilgiler için kullanın; [[memory]] onu kart, Soul, Litopys ve Data Bank ile karşılaştırır.

## Kitaplar nerede durur

**Lorebooks** bölümü tüm kitapları listeler. Listenin üstündeki **+** boş bir kitap, Molfar ile bir kitap oluşturur veya bir dosya içe aktarır; huni yalnızca global, kendi, paylaşılan veya bağlanmamış kitapları tutar. Açık bir kitabın **Entries**, **Rules** (ayarları) ve **Used by** (kartları) sekmeleri vardır. Bir kartın kitapları, kart düzenleyicideki **Lorebook** sekmesindedir; bir sohbette **Backstage** onları sohbetin üzerinde açar.

**Kaydetme.** Bir kitap, bir kart gibi kaydedilir. Bir şey kaydedilmediği sürece, altta **Save changes** ile bir çubuk durur: tüm kitap, girdileri ve kuralları için tek bir çubuk. **Show changes**, değişen, yeni ve silinen her girdiyi eskiden ne olduğu ve şimdi ne olduğuyla listeler ve **Put back** yalnızca onu geri alır. **Discard** her şeyi atar ve **Bring them back** bunu geri alır. Başka bir kitap açmak veya ayrılmak önce sorar. Dışa aktarma, saklanan kitabı kaydeder, bu yüzden kaydedilmemiş değişiklikleri de sorar.

## Bir kitap bir sohbete nasıl ulaşır

Bir sohbet şunları birlikte okur:

- **Global** anahtarı açık olan her kitap;
- kartın kendi kitabı ve bağladığı kitaplar (**Lorebook** sekmesi: "Add a book…", "New book", "Replace…", "Unlink");
- bir grupta, grubun kendi kitapları (**Lore** sekmesi) ve üyelerin kitapları, **Members' books** ne diyorsa o şekilde: "All members' books" (varsayılan), "Only the speaker's books" ya da "None of the members' books";
- personanızın kitapları (onun **Lorebooks** sekmesi);
- sohbetin World DM tarafından yazılan dünya kitabı ([[world-dm]]); bu kitap Lorebooks listesinde yer almaz.

Prompt panosu bir kitabı tek bir sohbet için kapatabilir ([[canvas]]). Birkaç kitap istemde tek bir alanı paylaşır ve aralarındaki en büyük **Scan depth** hepsi için geçerli olur. Dışa aktarılan bir kart kendi kitabını yanında götürür, bağlı olanları götürmez.

## Bir girdi nasıl içeri girer

1. **Tarama.** Her yanıttan önce uygulama en yeni mesajları (**Scan depth**, varsayılan 4; gizli olanlar atlanır) ve gönderdiğiniz mesajı okur. **Include names** konuşanların adlarını ekler; yazar notu, "Include in World Info scan" anahtarıyla katılır.
2. **Anahtarlar.** **When mentioned** girdisi, anahtarlarından biri bu metinde olduğunda tetiklenir; varsayılan olarak tam kelime olarak. Ukraynaca ya da Rusça bir anahtar, kelimesinin her biçimiyle eşleşir (üç harf ya da daha kısa kelimeler yalnızca yazıldığı gibi) ve büyük harfle yazılmış bir ad diğer alfabede de eşleşir: *Kael*, «Каел»'i bulur. Birkaç kelimelik bir anahtar, kelimelerin yan yana ve sırayla olmasını ister.
3. **Koşullar.** İkincil anahtarlar, şans, konuşan, sahne ve zamanlayıcılar onu yine de geride tutabilir ([[lorebook-entries]]).
4. **Always on** girdiler her yanıta girer; **By meaning** girdiler, bir embedding modeliyle, sohbet anlamca yakın olduğunda tetiklenir ([[memory]]).
5. **Özyineleme.** **Recursive scan** açıkken (varsayılan), tetiklenen girdilerin metni de taranır; böylece bir girdi bir başkasını getirebilir.
6. **Yer.** Girdiler bir bütçeyi paylaşır: modelin bağlamının yaklaşık dörtte biri. Daha yüksek **Order** önce yer alır; sığmayan bir girdi dışarıda kalır, daha kısa bir girdi ise yine sığabilir. **Ignore budget** her zaman girer.
7. **Yerleşim.** Her girdi kendi **Position**'ına gider; aynı yerde daha düşük Order önce gelir.

## Neyin tetiklendiğini görmek

**What fired** (sohbet başlığının **Story** menüsü) son yanıta neyin girdiğini, neyin geride tutulduğunu ve nedenini gösterir ([[memory]]). Bir kitapta **Test triggers** yapıştırılmış bir mesajı kontrol eder ("Use chat" bir sohbetin zamanlayıcılarını ve kartını ödünç verir); kitap listesinin "More" menüsündeki **Active in the open chat** açık sohbeti kontrol eder. İkisi de yalnızca anahtarları okur ve şans zarını asla atmaz.

## İçe aktarma, dışa aktarma, çeviri

İçe aktarma uygulamanın kendi dosyalarını ve SillyTavern World Info dosyalarını alır; metni olmayan girdiler atlanır. Dışa aktarma (listenin üstündeki ⋮ veya kitabın içinde) bir kitabı ya da hepsini bir zip içinde, uygulamanın biçiminde ve Global kapalı olarak kaydeder. **Translate this lorebook** (kitabın "More" menüsü) eski anahtarları yenilerinin yanında tutar.

## Molfar ve kitaplarınız

Kitap listesinin üstündeki **+**, **Create with Molfar** sizinle birlikte bir kitap kurar. Molfar ayrıca girdi ekleyebilir, değiştirebilir ve silebilir, bir kitap oluşturup onu bağlayabilir. Böyle bir değişikliği kendi sohbetinde gösterir ve yalnızca **Apply**'a bastığınızda yazar; paylaşılan bir kitapta kart, değişikliğin kaç başka karta, gruba, personaya ve sohbete ulaştığını söyler. Geri alma da sorar. Bir sohbetin dünya kitabı World sekmesinde düzenlenir. Bütün bir dünya gibi büyük bir işi doğrudan dosyaya yazabilir; yanıtı neyin değiştiğini söyler. Bkz. [[characters]], [[vertep:molfar]].
