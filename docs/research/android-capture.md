# Capturing a user's Pix activity from other Android apps

Research date: 2026-12-07. Scope: Android platform APIs and Google Play policy, plus a short iOS comparison. This file is read-only research for the pixhist project; it does not modify the repository.

**Bottom line.** On Android, the most policy-safe on-device capture surface — user-initiated and free of a restricted permission — is the share sheet (`ACTION_SEND` / `ACTION_SEND_MULTIPLE`). `NotificationListenerService` is technically capable of reading bank push notifications, but Google Play treats notification access as a sensitive capability and its published allowed examples are notification-management use cases, not financial-data extraction; for pixhist it is a conditional, likely sideload-only path. SMS is restricted to default SMS/Phone/Assistant handlers or a discretionary Play exception. `AccessibilityService` is not acceptable for this use: Play restricts it to disability tools or narrowly disclosed non-tool uses, requires respect for other apps' `FLAG_SECURE`, and Play Protect blocks internet-sideloaded APKs that declare it. On iOS there is a share extension but no public API to read other apps' notifications.

---

## 1. Receiving shared receipts: `ACTION_SEND` and `ACTION_SEND_MULTIPLE`

### 1.1 The documented contract

An app receives shared content by declaring an exported activity with an intent filter for `android.intent.action.SEND` (single item) or `android.intent.action.SEND_MULTIPLE` (multiple items), `android.intent.category.DEFAULT`, and one or more `<data android:mimeType="…">` entries. The sender puts text in `Intent.EXTRA_TEXT` (and optionally `Intent.EXTRA_HTML_TEXT`), or a content URI in `Intent.EXTRA_STREAM`; for multiple items, `EXTRA_STREAM` is a list of URIs. The intent's `getType()` is the MIME type of the payload. ([Android: receive data](https://developer.android.com/develop/ui/compose/sharing/receive), [Android: send data](https://developer.android.com/develop/ui/compose/sharing/send), [Intent reference](https://developer.android.com/reference/android/content/Intent#ACTION_SEND))

The documented MIME-type mapping is:

| Receiver registers for | Senders send |
|---|---|
| `text/*` | `text/plain`, `text/rtf`, `text/html`, `text/json` |
| `image/*` | `image/jpg`, `image/png`, `image/gif` |
| `video/*` | `video/mp4`, `video/3gp` |
| (file extension) | `application/pdf` |

Source: [Android: receive data — Support MIME types](https://developer.android.com/develop/ui/compose/sharing/receive). Android explicitly cautions against registering `*/*` unless the app can handle any content. ([same page](https://developer.android.com/develop/ui/compose/sharing/receive))

### 1.2 What Brazilian bank apps actually emit

I found no Brazilian bank documentation that publishes the MIME type of its "compartilhar comprovante" action, so this cannot be answered from a primary source. The observable evidence is:

- Itaú's official help page documents sharing payment/transfer receipts from the app, without naming a format. ([Itaú: como consulto meus comprovantes](https://www.itau.com.br/atendimento-itau/para-voce/pagamentos-transferencias/como-consulto-meus-comprovantes-de-pagamentos-e-transferencias))
- Nubank users report that the Pix receipt is shared as an image, and that screenshots are blocked by the app on Android. ([Nubank community: salvar comprovante em PDF ou PNG](https://comunidade.nubank.com.br/sugestoes-ideias/post/sugestao-salvar-comprovante-em-pdf-ou-png-utKaacOjhwePnOh), [Nubank community: compartilhar comprovante](https://www.reclameaqui.com.br/nubank/compartilhar-comprovante-de-pix_Te3BeaRLFvhGzXJh/))
- A Nubank community thread about PDF receipts confirms there is demand for PDF but does not show an official PDF share option for a single Pix receipt. ([Nubank community: comprovantes em PDF](https://comunidade.nubank.com.br/duvidas/post/comprovantes-em-pdf-l5doPhU4EGhr3FT))

**Practical answer (partly unverified):** a share target for pixhist should register `text/plain`, `application/pdf`, and `image/*` (at minimum `image/png` and `image/jpeg`), for both `ACTION_SEND` and `ACTION_SEND_MULTIPLE`. Text receipts and PDFs are documented Android formats; image receipts are the commonly reported bank behavior. If a bank sends `text/html` or a link, `text/*` would catch it, but a broad `text/*` filter also makes the app appear for ordinary links. Do not register `*/*`.

### 1.3 Content-URI permission handling

The sender is responsible for granting access. When sharing a `content://` URI it must add `Intent.FLAG_GRANT_READ_URI_PERMISSION` and should also set the URI in `ClipData`; since Android 4.1 (Jelly Bean) the flag applies to URIs in the intent's data and `ClipData`, and if the sender does not set `ClipData` the system copies the data URI into it when `startActivity()` is called. ([Intent reference: `ACTION_SEND`](https://developer.android.com/reference/android/content/Intent#ACTION_SEND), [`FLAG_GRANT_READ_URI_PERMISSION`](https://developer.android.com/reference/android/content/Intent#FLAG_GRANT_READ_URI_PERMISSION)) A raw `file://` URI is not acceptable for a modern sender: `FileUriExposedException` is thrown on API 24 and higher, which is why the docs push `FileProvider`/`content://`. ([Android: sharing simple data](https://developer.android.com/training/sharing/send))

The receiver must:

1. Read `Intent.EXTRA_STREAM` for a single URI, or `Intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)` for `ACTION_SEND_MULTIPLE`; also inspect `intent.getClipData()` because some senders populate only `ClipData`. ([Android: receive data](https://developer.android.com/develop/ui/compose/sharing/receive), [Intent reference](https://developer.android.com/reference/android/content/Intent#EXTRA_STREAM))
2. Open the URI through `ContentResolver.openInputStream(uri)`; per-URI grants are exactly the mechanism that avoids requesting `READ_EXTERNAL_STORAGE`. ([Android: per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri))
3. Treat the grant as temporary. It is tied to the intent/activity; `FLAG_GRANT_PERSISTABLE_URI_PERMISSION` exists, but a share sender normally does not set it, and a receiver cannot persist a non-persistable grant. Copy the bytes into app storage or parse them immediately; do not store the URI for a later background upload. ([Intent flags](https://developer.android.com/reference/android/content/Intent#FLAG_GRANT_READ_URI_PERMISSION), [per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri))
4. Check the actual type per URI with `ContentResolver.getType(uri)`; do not trust the intent type alone, because a sender may send `*/*` or a wrong type. ([Android: send data — use the right MIME type](https://developer.android.com/develop/ui/compose/sharing/send))
5. Be robust to a missing grant (`SecurityException` / `FileNotFoundException`) and to null/empty `EXTRA_STREAM`.

The receiving activity must be `android:exported="true"` because it has an intent filter; Android 12+ requires the explicit attribute. ([Android: receive data — manifest example](https://developer.android.com/develop/ui/compose/sharing/receive)) No runtime permission is needed.

### 1.4 Policy status

This path uses no restricted permission and is initiated by the user tapping Share and choosing pixhist. It is the least risky capture surface for a Play release. The general User Data, Data safety, privacy-policy, and financial-services rules still apply to the data that is then sent off-device (sections 5.2–5.4).

---

## 2. `NotificationListenerService` (NLS)

### 2.1 What it can read

An NLS is a service the system binds to when the user grants "notification access". It must declare `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` (protection level `signature`, so only the system can bind it) and an intent filter with `android.service.notification.NotificationListenerService`. ([NotificationListenerService reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService), [Manifest.permission](https://developer.android.com/reference/android/Manifest.permission#BIND_NOTIFICATION_LISTENER_SERVICE))

The listener receives:

- `onNotificationPosted(StatusBarNotification, RankingMap)` for new notifications, and `onNotificationRemoved(...)` when they are removed. ([NLS reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService#onNotificationPosted(android.service.notification.StatusBarNotification,%20android.service.notification.NotificationListenerService.RankingMap)))
- A `StatusBarNotification` that carries the source package name, a unique key, the post time, the `Notification` object, and its identifying tag/id. ([StatusBarNotification reference](https://developer.android.com/reference/android/service/notification/StatusBarNotification))
- `getActiveNotifications()` for the list of outstanding notifications visible to the current user, and `getActiveNotifications(String[] keys)` for specific ones. ([NLS reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService#getActiveNotifications()))
- The notification's `extras` bundle. The documented keys include `Notification.EXTRA_TITLE`, `EXTRA_TEXT`, `EXTRA_BIG_TEXT`, `EXTRA_SUB_TEXT`, `EXTRA_INFO_TEXT`, `EXTRA_TEXT_LINES` (InboxStyle), `EXTRA_MESSAGES` (MessagingStyle), `EXTRA_CONVERSATION_TITLE`, and progress fields. ([Notification reference](https://developer.android.com/reference/android/app/Notification#EXTRA_TITLE))

That is enough to read the title/text of typical bank push notifications ("Pix recebido", amount, payer name), subject to the redaction described below. The listener can also see the notification's actions and ranking, and can cancel notifications; pixhist would need only the read side.

Limits that matter:

- A listener cannot get notification access or be bound on low-RAM devices running Android Q (API 29) or lower, and the system ignores listeners running in a work profile. ([NLS reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService))
- There is no history beyond what is still active: `getActiveNotifications()` returns currently posted notifications, and a listener cannot recover a notification after it has been removed. A listener that was not enabled when a notification was posted can still see it through `getActiveNotifications()` while it remains active, but not afterwards. Notifications can be updated and re-posted, so deduplication is required. (API behavior, inference from the methods above.)
- If the app is force-stopped or the listener is disabled, events stop. The system binds the service, but pixhist cannot assume uninterrupted delivery. (Operational inference.)

### 2.2 Granting access

Notification access is a special app access, not a runtime permission. The user enables it in system settings; the app sends the user to the activity matching `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` and can check the result with `NotificationManager.isNotificationListenerAccessGranted(ComponentName)`. ([NotificationManager reference](https://developer.android.com/reference/android/app/NotificationManager#isNotificationListenerAccessGranted(android.content.ComponentName)))

### 2.3 Android 15+ redaction of sensitive notifications

Android 15 (API 35) stops "untrusted" apps that implement an NLS from reading unredacted content from notifications where an OTP has been detected. Trusted apps, such as companion-device-manager associations, are exempt. ([Android 15 behavior changes — all apps](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction))

The exemption is the permission `android.permission.RECEIVE_SENSITIVE_NOTIFICATIONS`, whose documented protection level is `signature|preinstalled|knownSigner|role`; a normal Play app cannot obtain it by simply requesting it. Its documentation says apps with an NLS but without this permission "will not be able to view certain types of sensitive information contained in notifications". ([Manifest.permission: RECEIVE_SENSITIVE_NOTIFICATIONS](https://developer.android.com/reference/android/Manifest.permission#RECEIVE_SENSITIVE_NOTIFICATIONS))

For pixhist this means: ordinary bank Pix notifications are readable if they are not classified as sensitive/OTP; a bank notification that includes a one-time code can arrive redacted. The app cannot lift that redaction through a normal permission request. The Android 15 OTP rule is the recent listener-content restriction I could confirm; I found no earlier general redaction of notification content for listeners. (The exact set of notifications the platform classifies as sensitive beyond OTP is not fully documented; see “Could not confirm”.)

### 2.4 Google Play policy on notification access

I could not find a dedicated “NotificationListenerService” policy page in the Play policy library; notification access appears to be governed by the general sensitive-permissions and User Data policies, plus Play Protect guidance.

- Play's **Permissions and APIs that Access Sensitive Information** policy covers Dangerous, Special, Signature, and documented restricted permissions. It requires that a permission be necessary for current, promoted core functionality; that access be requested in context; that the user consent; that data not be sold or shared for sale; and that any new use get new consent. ([Play: Permissions and APIs that Access Sensitive Information](https://support.google.com/googleplay/android-developer/answer/16558241))
- Play Protect's developer guidance gives the published examples for `BIND_NOTIFICATION_LISTENER_SERVICE`:
  - **Allowed examples:** health/fitness apps relaying notifications to wearables; apps that aggregate notifications to help users focus; apps that show notifications on alternate interfaces such as widgets or launchers.
  - **Disallowed examples:** accessing notification content without explicit user consent; hiding or preventing notifications from other apps without prior consent. ([Google Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance))
- Internet-sideloaded apps (installed from browsers, messaging apps, or file managers) that declare `NOTIFICATION_LISTENER`, `RECEIVE_SMS`, `READ_SMS`, or `ACCESSIBILITY` are treated as high-risk; Play Protect automatically blocks installation when any of those permissions is declared. ([same Play Protect page](https://developers.google.com/android/play-protect/warning-dev-guidance))
- I could not find `BIND_NOTIFICATION_LISTENER_SERVICE` named as a separate declaration category in the published Permissions Declaration Form article, which describes a declaration for high-risk/sensitive permissions such as SMS/Call Log. ([Play: Declare permissions for your app](https://support.google.com/googleplay/android-developer/answer/9214102)) Whether Play Console will require a declaration for a given NLS build is not confirmed by a public page; see “Could not confirm”.

A Pix-history extractor is not one of the published allowed examples. It is also not categorically banned: the policy text is purpose-based, and a user-consented, prominently disclosed, core-feature use could in principle pass review. In practice this is a discretionary review risk, and the store listing must make notification access a promoted core feature, not a hidden data source. (Assessment, not a policy quote.)

### 2.5 Assessment for pixhist

Technically, NLS can read many bank Pix push notifications and is the only on-device way to get them without the user sharing each one. Policy-wise it is the most uncertain of the non-accessibility options:

- It is a special/signature-level capability subject to Play's sensitive-permissions policy and Play Protect examples.
- Android 15+ OTP redaction limits what can be read, and the bypass permission is not available to a normal app.
- It does not work in a work profile.
- An APK distributed outside an app store that declares it may be blocked by Play Protect when installed from an internet-sideloading source.

**Conclusion:** do not make NLS the default Play capture path for pixhist. If it is offered at all, make it optional, use a separate build flavor, show an in-app prominent disclosure and affirmative consent before sending the user to notification settings, declare it accurately in Data safety, and expect review pushback. It is a reasonable **sideload-only** feature for users who understand the access, but even then Play Protect installation blocking and Android's restricted settings must be handled.

---

## 3. `AccessibilityService`: why it is not acceptable

### 3.1 What it can do

An accessibility service is defined as an app that enhances the UI to assist users with disabilities; it runs in the background, can inspect screen content, and can interact with apps on the user's behalf. `android:canRetrieveWindowContent="true"` is required to read the UI hierarchy, and `android:canPerformGestures="true"` is required to dispatch gestures. The Android guide explicitly says an accessibility service is "a specialized tool, not a standard way to make your app accessible" and that it should be built only for a general-purpose assistive tool. ([Android: create your own accessibility service](https://developer.android.com/guide/topics/ui/accessibility/service))

That means it *could* scrape a bank app's receipt screen or transaction list. That is exactly why Play restricts it.

### 3.2 Play policy

- The **AccessibilityService API** policy says the API cannot be used to work around Android security/privacy controls, change the UI deceptively, or autonomously initiate/plan/execute actions. Apps whose core purpose is disability support may set `isAccessibilityTool=true`; all other apps using the API must complete a Play Console declaration, provide prominent in-app disclosure, obtain affirmative consent, and use narrower APIs where possible. Apps targeting Android 12+ with an AccessibilityService need the declaration and Play approval (since 3 November 2021). ([Play: Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491))
- The policy's non-tool examples include automation tools, assistants, monitoring apps, cleaners, password managers, and launchers. pixhist would be a monitoring/automation app, not an accessibility tool. ([same page](https://support.google.com/googleplay/android-developer/answer/10964491))
- Play's **Device and Network Abuse** policy requires apps to respect another app's `FLAG_SECURE` and not create workarounds; only Accessibility Tools are exempt, and even they may not transmit, save, or cache `FLAG_SECURE` content for access outside the device. ([Play: Device and Network Abuse — Flag Secure Requirements](https://support.google.com/googleplay/android-developer/answer/16559646)) Some bank apps set `FLAG_SECURE` on receipt/account screens (Nubank users report that screenshots are blocked on Android), so using accessibility to read them is likely to be treated as a bypass.
- Android 13+ can restrict accessibility settings for apps installed outside an app store; the user must go to App info → “Allow restricted settings” to enable the service. The Android Help page describes this as a protection for "some device settings" and gives accessibility as the example. ([Android Help: Learn about restricted settings](https://support.google.com/android/answer/12623953))
- Play Protect treats internet-sideloaded apps declaring `ACCESSIBILITY` as high-risk and automatically blocks installation. ([Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance))

**Conclusion:** `AccessibilityService` is not acceptable for pixhist on Play. It is also a poor sideload choice: restricted settings make enabling it a multi-step manual process, users get security warnings, and it reads data the bank deliberately protects. Do not implement it.

---

## 4. SMS permissions

Play restricts the SMS permission group (`READ_SMS`, `RECEIVE_SMS`, `RECEIVE_MMS`, `SEND_SMS`, `WRITE_SMS`, `RECEIVE_WAP_PUSH`) to apps that are the actively registered default SMS, Phone, or Assistant handler. Apps lacking that capability may not declare the permissions in the manifest (with a narrow exception process), must stop using them when they lose the role, and may use the data only for the approved core functionality. ([Play: Use of SMS or Call Log permission groups](https://support.google.com/googleplay/android-developer/answer/10208820))

The same article lists discretionary exceptions for apps that are not default handlers, including:

- “SMS-based financial transactions (for example, Unified Payments Interface (UPI), verifications for financial transactions)” — `READ_SMS`, `RECEIVE_MMS`, `RECEIVE_SMS`, `RECEIVE_WAP_PUSH`, `SEND_SMS`.
- “SMS-based money management (for example, apps that track and manage budget)” — `READ_SMS`, `RECEIVE_MMS`, `RECEIVE_SMS`, `RECEIVE_WAP_PUSH`.

Those exceptions are subject to Google Play review and approval, and the app must submit the Permissions Declaration Form. ([same page](https://support.google.com/googleplay/android-developer/answer/10208820), [Play: Declare permissions](https://support.google.com/googleplay/android-developer/answer/9214102)) The article also lists invalid uses, including “SMS or phone notification enhancement and alerts” when the app is not the default handler or an eligible exception. ([same page](https://support.google.com/googleplay/android-developer/answer/10208820))

Sideloading does not avoid the problem: Play Protect automatically blocks internet-sideloaded APKs that declare `RECEIVE_SMS` or `READ_SMS`. ([Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance))

For pixhist, SMS is low-value: Pix notifications are normally push notifications from the bank app, not SMS. (Inference from the Pix/bank app model; not a documented bank statement.) SMS capture would be an exception request with a real chance of rejection, plus Play Protect blocking for sideloads. Do not rely on it.

---

## 5. Play financial-services, data, deletion, and brand rules

### 5.1 Financial Services policy and Brazil specifics

Play's **Financial Services** policy says it covers apps related to the management or investment of money and cryptocurrencies, including personalized advice; apps must comply with local regulations and complete the **Financial features declaration** in Play Console. The declaration categories include Banking and loans (e.g. “Banking”), Payments and transfers (e.g. “Mobile payments and digital wallets”, “Money transfer and wire services”), and Support services (“Other”). ([Play: Financial Services](https://support.google.com/googleplay/android-developer/answer/9876821), [Play: Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271))

There is **no Brazil-specific section** in the Financial Services policy. Its country-specific documentation requirements list the United States, India, Indonesia, the Philippines, Nigeria, Kenya, Pakistan, and Thailand, not Brazil. ([Play: Financial Services — Country specific requirements](https://support.google.com/googleplay/android-developer/answer/9876821)) Google's separate Brazil distribution page covers merchant verification, the Digital ECA, and age ratings, not Pix or a Pix-specific Play license. ([Play: Requirements for distributing apps in Brazil](https://support.google.com/googleplay/android-developer/answer/6223646))

So: Brazil does not add a Play financial-services license for a Pix history viewer, but the app still needs the Financial features declaration (all apps must complete it, even to say they have no financial features) and must comply with Brazilian law outside Play (notably LGPD for CPF/financial personal data). The latter is outside the scope of this report and was not researched to primary-source depth. A read-only history viewer does not itself provide a payment service; if pixhist ever initiates Pix payments or holds funds, Brazilian payment-institution rules and Play's financial-services review would apply. (Boundary assessment, not a legal opinion.) Within the declaration, a read-only history viewer is closest to “Other” under Support services; “Banking” or “Money transfer” would describe services pixhist does not provide. Confirm the selection in Play Console, because the declaration is reviewed. (Assessment.)

### 5.2 User Data policy

Play's **User Data** policy treats financial and payment information as personal and sensitive user data. It requires limiting access/collection/use/sharing to app functionality and purposes the user reasonably expects; secure handling including modern cryptography in transit; runtime permission requests where applicable; no sale; a privacy policy in the store listing and in the app; and prominent in-app disclosure plus affirmative consent when collection is not within the user's reasonable expectation (for example, background collection). ([Play: User Data](https://support.google.com/googleplay/android-developer/answer/10144311))

Two specific rules matter for pixhist:

- The app “must never publicly disclose any personal and sensitive user data related to financial or payment activities or any government identification numbers.” ([Play: User Data — Restrictions for Personal and Sensitive Data Access](https://support.google.com/googleplay/android-developer/answer/10144311))
- Prominent disclosure must be inside the app, in normal usage, separate from the privacy policy, and followed by an affirmative action; it cannot be only in the store listing or policy. ([Play: User Data — Prominent Disclosure & Consent](https://support.google.com/googleplay/android-developer/answer/10144311))

### 5.3 Data safety form

All apps on Play must complete the Data safety form, including apps that collect nothing. “Collection” means transmitting data off the user's device; on-device-only processing is not collection, and end-to-end encrypted data that the developer cannot read is not collection. “Sharing” means transfer to a third party, with exceptions for service providers and legal purposes. ([Play: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469))

The relevant data types for pixhist are:

- **Financial info → Purchase history:** “Information about purchases or transactions a user has made.” Pix inflows/outflows fit this.
- **Financial info → User payment info:** “Information about a user's financial accounts such as credit card number.” Bank branch/account numbers and possibly Pix keys fit this.
- **Financial info → Other financial info:** amounts, balances, and other financial information not covered above.
- **Personal info → Name, User IDs, Other info:** owner name, CPF/CNPJ, account IDs, counterparty names/documents if stored.
- **Messages → SMS or MMS:** only if the app reads SMS (not recommended).
- **Files and docs:** receipts, if stored as files and transmitted off-device.

Sources: [Play: Data safety — data types](https://support.google.com/googleplay/android-developer/answer/10787469). For each type the form asks whether it is collected, shared, optional or required, the purposes (e.g. App functionality), whether it is encrypted in transit, and whether there is a deletion mechanism. ([same page](https://support.google.com/googleplay/android-developer/answer/10787469)) Because the history is keyed to the owner's CPF/CNPJ, it is linked to the user rather than anonymous. If the app cannot deliver its core Pix-history feature without the data, declare the financial types as required; if the app is usable without connecting an account, the connection data can be optional.

For a self-hosted pixhist, the app transmits the data to the user's own server. That is still “collection” under Play's definition (it leaves the device), even if the developer never receives it. “Sharing” depends on who controls the server: a server the user runs is not a third-party organization in the ordinary sense; a pixhist-hosted service would be the developer's first-party processing, not “sharing”; an external analytics/LLM provider would be sharing and must be declared. The form must match the actual distributed configuration.

### 5.4 Account deletion

If the app allows users to create an account from within the app, Play requires:

- an in-app path to request deletion of the app account and associated data;
- an external web resource for the same request, with its URL entered in the designated Play Console field; the link must be functional, relevant, prominently feature the deletion path, reference the app/developer, and let users request deletion without reinstalling the app;
- deletion of all user data associated with the account on request; temporary deactivation/freezing is not deletion. Retention for security, fraud prevention, or regulatory compliance is allowed only if clearly disclosed. ([Play: Understanding account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111), [Play: User Data — Account Deletion Requirement](https://support.google.com/googleplay/android-developer/answer/10144311))

All developers must also answer the Data deletion questions in the Data safety form. ([Play: account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111))

For pixhist, `DELETE /v1/owner` is the natural backend for this, but the Play-facing deletion flow must also delete tokens, accounts, raw payloads, and any local cache; a “disconnect account” is not account deletion. If the app has no account creation (token-only, local-only), the requirement may not apply, but the Data safety deletion questions still do.

### 5.5 Brand restrictions: Pix and banks

**Google Play.** The **Impersonation** policy prohibits misleading users about identity/affiliation, including icons, descriptions, titles, and in-app elements that imply a relationship with another company, developer, entity, or app; false “official” claims are a violation. ([Play: Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374)) The **Intellectual Property** policy prohibits trademark infringement and requires permission for third-party brand names, logos, and graphic assets; using another party's trademark in a way likely to confuse users can lead to suspension. ([Play: Intellectual Property](https://support.google.com/googleplay/android-developer/answer/9888072))

**Pix brand (Banco Central do Brasil).** The Pix brand is the exclusive property of the BCB, which grants Pix participants a temporary, non-exclusive, non-transferable license to use the word and symbol forms; any use must follow the Pix Regulation and the Manual of Use of the Brand. Participants are prohibited from registering a company name, trade name, logo, or internet domain referring to the Pix brand, from associating the brand with products not related to the arrangement, and from using the brand beyond the Regulation/Manual. ([Resolution BCB 1/2020, Annex, Arts. 16–18](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Pix_Regulation/Resolution_BCB_1.pdf))

The current Manual of Use of the Brand is version 1.6, 14 May 2025. Its “Nome Pix” section says the name Pix may not be used as a prefix or suffix to create derivative names, and may not be used indiscriminately to create composite names or associate Pix with other products/brands; educational/informative uses such as “Palestras Pix” or “Conhecendo o Pix” are admitted. “Pix em textos” requires “Pix” with a capital P and lowercase “ix” (or all caps if the whole text is all caps), forbids italics/underline/quotes for emphasis, and allows bold. The symbol must not be redrawn, distorted, outlined, given gradients/shadows/effects, or combined with other elements; official BCB files must be used, and the Manual's color and application rules still apply (the symbol may adopt the app's predominant color in mobile app menus). ([BCB: Manual de Uso da Marca Pix v1.6](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf))

pixhist is not a Pix participant. It has no license to use the Pix brand as its identity. The safe reading is: do not use the Pix symbol or logo, do not put “Pix” in the app name or icon, do not create a composite mark such as “PixHist”, and do not use “Powered by Pix” (the Manual reserves that for platforms that offer Pix functionality aggregated to services/products/benefits related to the arrangement). A descriptive subtitle such as “histórico de Pix” in body text, with the correct capitalization and a clear disclaimer of non-affiliation, is the least risky use; it is still a judgment call for Play review and BCB brand enforcement. ([Manual v1.6](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf))

**Bank brands.** Bank names and logos are trademarks; using them in the app icon, title, screenshots, or store listing can imply affiliation and trigger Impersonation/IP enforcement. Prefer “seu banco” or a plain-text list of supported integrations without logos, with a disclaimer that pixhist is not affiliated with any bank. (Assessment from the Play policies above; I found no bank-specific Play rule that overrides this general analysis.)

---

## 6. iOS equivalents (brief)

**Share extension.** iOS uses a Share extension (`NSExtensionPointIdentifier` = `com.apple.share-services`). It receives an `NSExtensionContext` with `NSExtensionItem` attachments such as text, URLs, images, and files; the extension should validate content and can copy it to a shared App Group container for the main app. ([Apple: App Extension Programming Guide — Share](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html)) The activation rule is declared with `NSExtensionActivationRule`; the documented keys include `NSExtensionActivationSupportsText`, `NSExtensionActivationSupportsFileWithMaxCount`, `NSExtensionActivationSupportsImageWithMaxCount`, and `NSExtensionActivationSupportsWebURLWithMaxCount`. ([Apple: NSExtensionActivationRule](https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionattributes/nsextensionactivationrule))

This is the iOS analogue of Android's share sheet: user-initiated, no special permission, and explicitly preferred by App Review's data-minimization guidance (“use the out-of-process picker or a share sheet rather than requesting full access to protected resources”). ([Apple App Review Guidelines 5.1.1(iii)](https://developer.apple.com/app-store/review/guidelines/))

**No notification access.** iOS has no public API for a third-party app to read other apps' notifications. `UNNotificationServiceExtension` is launched only for a remote notification delivered to *your* app, to modify its content before display; it does not observe other apps' notifications. ([Apple: UNNotificationServiceExtension](https://developer.apple.com/documentation/usernotifications/unnotificationserviceextension)) There is also no Android-style accessibility service that can read another app's UI. So iOS capture is limited to the share extension, file import, and server-side connectors. (The negative “no API” statement is inferred from the documented scope of the notification APIs; see “Could not confirm”.)

**App Review rules that matter.** Privacy policy and disclosure requirements are in 5.1.1(i); data minimization and share-sheet preference in 5.1.1(iii); account deletion within the app if account creation exists in 5.1.1(v); highly regulated fields such as banking/financial services must be submitted by a legal entity that provides the services, not an individual developer, in 5.1.1(ix); copycat/impersonation and brand use are in 4.1. ([Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)) App privacy labels must declare Financial Info (Payment Info, Other Financial Info), Purchases (Purchase History), User ID, and other collected types, with purposes such as App Functionality. ([Apple: App privacy details](https://developer.apple.com/app-store/app-privacy-details/))

---

## 7. Ranked capture methods: Play-safe vs sideload-only

“Play-safe” here means no restricted permission and no known Play policy category that prohibits the use; it does not exempt the app from the User Data, Data safety, privacy-policy, account-deletion, or financial-features rules.

### Play-safe

| Rank | Method | Why it is safe | Caveats |
|---|---|---|---|
| 1 | **Share sheet receipt ingestion** (`ACTION_SEND` / `ACTION_SEND_MULTIPLE`) | User-initiated; no special permission; documented intent contract; Play's data-minimization guidance favors share sheets. ([Android receive](https://developer.android.com/develop/ui/compose/sharing/receive), [Play permissions policy](https://support.google.com/googleplay/android-developer/answer/16558241)) | Must handle text, PDF, and image receipts; images need OCR or a clear rejection; URI grant is temporary; no `*/*`. |
| 2 | **User-picked file import** (SAF/`ACTION_OPEN_DOCUMENT`) | User-initiated; no broad storage permission; same parsing path as receipts. ([Android: per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri)) | Not a capture path for notifications; depends on the user exporting a file. |
| 3 | **Server-side connectors** (BCB Pix webhook, Open Finance, canonical JSON push) | No Android permission at all; the phone only reads the user's server. Safest overall, though not an on-device capture method. ([Project contract](/home/vgpnk/Projects/pixhist/docs/CONTRACT.md)) | Requires the server/connector to be operated and secured; Open Finance/BCB access has its own regulatory requirements outside Play. |

### Conditional / sideload-only

| Rank | Method | Play status | Sideload status | Why |
|---|---|---|---|---|
| 4 | **`NotificationListenerService`** | Conditional and high-risk. Notification access is a special/signature capability; Play's published allowed examples are notification-management uses, not financial extraction; review is discretionary. ([Play permissions](https://support.google.com/googleplay/android-developer/answer/16558241), [Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)) | Possible, but internet-sideloaded APKs declaring `NOTIFICATION_LISTENER` are automatically blocked by Play Protect; users may need a non-internet installer. ([Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)) | Reads bank push notifications, but Android 15+ OTP redaction and work-profile limits apply. ([Android 15](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction), [NLS reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService)) |
| 5 | **SMS** | Not viable for Play unless the app is the default SMS/Assistant handler or gets a discretionary exception for SMS-based money management/financial transactions, with declaration and approval. ([Play SMS policy](https://support.google.com/googleplay/android-developer/answer/10208820)) | Possible only with the same permission; internet-sideloaded APKs declaring `READ_SMS`/`RECEIVE_SMS` are blocked by Play Protect. ([Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)) | Pix is normally push, not SMS; the permission is heavily policed. |
| 6 | **`AccessibilityService`** | Not acceptable. Play restricts it to disability tools or narrowly disclosed non-tool uses; must respect `FLAG_SECURE`; requires declaration/approval. ([Play AccessibilityService policy](https://support.google.com/googleplay/android-developer/answer/10964491), [Play Flag Secure](https://support.google.com/googleplay/android-developer/answer/16559646)) | Possible only after “Allow restricted settings”; internet-sideloaded APKs declaring `ACCESSIBILITY` are blocked by Play Protect; users see security warnings. ([Android Help](https://support.google.com/android/answer/12623953), [Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)) | Reads bank screens the bank may protect with `FLAG_SECURE`; high abuse risk; do not implement. |

A screenshot/`MediaProjection` approach is not a better option: some bank apps set `FLAG_SECURE` (Nubank users report screenshot blocking), and Play requires apps to respect it. ([Play: Flag Secure Requirements](https://support.google.com/googleplay/android-developer/answer/16559646))

---

## 8. What I could not confirm from a primary source

1. **Exact MIME types emitted by each Brazilian bank app.** I found no bank or BCB document specifying them. The image behavior for Nubank comes from user/community reports; Itaú's official help documents sharing but not a format. PDF and text are documented Android formats but not confirmed as bank receipt formats.
2. **Whether Play Console requires a specific declaration for `BIND_NOTIFICATION_LISTENER_SERVICE`.** The published Permissions Declaration Form article names SMS/Call Log and similar high-risk permissions; no notification-listener section was found. The actual release flow in Play Console may still prompt for one.
3. **Whether Android 13+ “restricted settings” blocks notification access as well as accessibility.** The official Android Help page says “some device settings” and uses accessibility as its example; secondary reports say notification access is also covered. Not confirmed by an official page.
4. **Whether Brazilian bank Pix push notifications are ever classified as sensitive and redacted on Android 15+.** The official behavior change covers OTP detection; the exact platform classifier and whether a given bank's “Pix received” notification is caught are not documented.
5. **Whether Play Protect blocks ADB-installed APKs.** The Play Protect page describes blocking for “internet-sideloading sources” (browsers, messaging apps, file managers); ADB/developer installs are not addressed there.
6. **An explicit Apple statement that iOS has no API for reading other apps' notifications.** The conclusion is inferred from the documented scope of `UNNotificationServiceExtension` (only the app's own remote notifications) and the absence of a public cross-app notification API.
7. **A newer BCB brand manual than v1.6.** The official BCB PDF is v1.6 (14 May 2025); no v1.7 was confirmed.
8. **Brazilian LGPD / ANPD specifics for this exact processing.** The report only notes that LGPD applies to CPF/financial personal data; it was not researched to article-level depth here.
9. **How Play review will treat pixhist's specific NLS use.** Policy is purpose-based and discretionary; no public decision on a Pix-history use case exists.

---

## 9. Implications for pixhist

### Must do

1. **Make the share sheet the primary Android capture path.** Declare an exported activity with separate intent filters for `ACTION_SEND` and `ACTION_SEND_MULTIPLE`, covering `text/plain`, `application/pdf`, and `image/*` (at least `image/png`, `image/jpeg`). Handle `EXTRA_TEXT`, `EXTRA_STREAM`, and `ClipData`; read content URIs immediately through `ContentResolver`; copy bytes to cache before any background upload; never request `READ_EXTERNAL_STORAGE` for this. ([Android receive](https://developer.android.com/develop/ui/compose/sharing/receive), [per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri))
2. **Resolve the contract gap for image receipts.** `docs/CONTRACT.md` says `POST /v1/ingest/receipt` accepts `text/plain`, `application/pdf` (text layer only), and JSON, and explicitly does not OCR scanned images. Bank apps commonly share receipts as images. Either add OCR/image parsing to the receipt connector or make the Android app reject images with a clear “export as PDF/text” message; do not silently advertise image support. This is a contract defect for the coordinator to decide.
3. **Keep NLS out of the default Play build.** If it is offered, make it an optional, separately explained feature with a separate build flavor, a prominent in-app disclosure before the notification-access settings screen, affirmative consent, and a Data safety declaration. Do not make notification access the promoted core feature unless the product is repositioned as a notification aggregator.
4. **Do not request SMS or Accessibility permissions.** Both are policy-blocked for this use on Play, and both trigger Play Protect blocks for internet-sideloaded APKs. Accessibility also conflicts with bank `FLAG_SECURE` protections.
5. **Complete the Financial features declaration and the Data safety form accurately.** Declare financial info (purchase history/other financial info), user payment info (bank account numbers), personal info (name, CPF/CNPJ, user IDs), and messages only if SMS is ever read. Declare collection even when the destination is the user's self-hosted server; declare sharing only for actual third-party recipients. State that data is encrypted in transit and that deletion is available. ([Play Financial Services](https://support.google.com/googleplay/android-developer/answer/9876821), [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469))
6. **Implement Play-compliant account deletion.** In-app path plus an external web resource linked in Play Console; delete the owner, accounts, tokens, Pix entries, raw payloads, and local caches; do not substitute “disconnect account” or “freeze”. ([Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111))
7. **Publish a privacy policy in Play Console and in the app** that describes the self-hosted server model, the share-sheet/notification processing, token handling, retention, deletion, and the fact that financial data is never sold. Never expose financial data or CPF/CNPJ publicly; exports must require the owner/read token. ([Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311))
8. **Use a neutral brand.** Do not use the Pix symbol/logo, do not put “Pix” in the app name or icon, and do not create a “PixHist” composite mark without BCB permission. Do not use bank logos or bank names in the icon/title. A body-text description (“histórico de Pix”) with correct capitalization and a clear non-affiliation disclaimer is the least risky option. ([BCB Manual v1.6](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf), [Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374), [Play IP](https://support.google.com/googleplay/android-developer/answer/9888072))
9. **On iOS, ship only a share extension and server connectors.** There is no notification access to replicate. Declare the financial data in App Privacy labels, provide in-app account deletion, and note App Review 5.1.1(ix): banking/financial-services apps must be submitted by a legal entity, not an individual. ([Apple share extension](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html), [App Review](https://developer.apple.com/app-store/review/guidelines/), [App privacy details](https://developer.apple.com/app-store/app-privacy-details/))

### Must not do

- Do not use `AccessibilityService` to scrape bank screens or notifications.
- Do not request SMS permissions for a Pix-history app; the exception is discretionary and the permission is heavily abused.
- Do not advertise image receipt support unless OCR/image parsing exists.
- Do not publish unauthenticated export links, logs, or SQLite files containing financial data or CPF/CNPJ.
- Do not use the Pix logo, “Powered by Pix”, bank logos, or an “official” claim without written permission.
- Do not rely on `RECEIVE_SENSITIVE_NOTIFICATIONS`; a normal app cannot obtain it.

### Document

- In the Android app and README: which capture paths exist, which require special access, and that NLS/SMS/Accessibility are sideload-only or unsupported for Play.
- In the privacy policy: the exact data types, the self-hosted server trust model, token scopes, retention, and deletion.
- In the research/ops notes: the unverified items in section 8, especially bank MIME types and Play's NLS declaration behavior, and re-test them against the current Play Console and bank app versions before release.

### Final ranking (Play-safe vs sideload-only)

| Rank | Method | Play release | Sideload |
|---|---|---|---|
| 1 | Share sheet (`ACTION_SEND` / `ACTION_SEND_MULTIPLE`) | **Safe.** User-initiated, no special permission; the primary recommended path. | Not needed. |
| 2 | User-picked file import (SAF/`ACTION_OPEN_DOCUMENT`) | **Safe.** No broad storage permission; same receipt parser. | Not needed. |
| 3 | Server-side connectors (BCB webhook, Open Finance, canonical push) | **Safe.** No Android permission; the phone only reads the server. | Not needed. |
| 4 | `NotificationListenerService` | **Conditional / high-risk.** Notification access is a sensitive capability; published allowed examples are notification-management uses, not financial extraction. | Possible, but internet-sideloaded APKs declaring `NOTIFICATION_LISTENER` are auto-blocked by Play Protect; handle restricted settings. |
| 5 | SMS | **Not viable** unless default SMS/Assistant handler or a discretionary Play exception, with declaration and approval. | Same permission; Play Protect blocks internet-sideloaded `READ_SMS`/`RECEIVE_SMS` APKs. |
| 6 | `AccessibilityService` | **Not acceptable.** Disability-tool or narrow non-tool use; must respect `FLAG_SECURE`; declaration/approval. | Possible only after “Allow restricted settings”; Play Protect blocks internet-sideloaded `ACCESSIBILITY` APKs; do not implement. |

This ranking is the report's final answer: for a Play Store release, use the share sheet and server-side connectors; treat NLS as an optional sideload/experiment, SMS as non-viable, and Accessibility as prohibited.
