<div align="center">

<img src="icon128.png" width="96" alt="TeletalkAutoFiller icon">

# TeletalkAutoFiller

A Chrome extension that fills Teletalk job application forms from a saved profile.

[![Download extension](docs/download.svg)](https://nazmussakib247.github.io/teletalk-autofiller/)

![Total downloads](https://img.shields.io/github/downloads/Nazmussakib247/teletalk-autofiller/total?style=for-the-badge&label=Total%20downloads&labelColor=0e3420&color=1a7f37)

</div>

Applying for government jobs in Bangladesh means typing the same name, address and results into a 50+ field form for every post. Save those details once, open the application form, and click one button.

[![Watch the promo video on YouTube](docs/promo.jpg)](https://youtu.be/xirDd5RVkMg)

This is an unofficial tool. It is not affiliated with Teletalk.

## Video tutorial

[![Watch the tutorial on YouTube](docs/tutorial.jpg)](https://youtu.be/T-XDQa46Br8)

## What it fills

- Personal details, NID, birth registration, passport, quota, contact details
- Present and permanent address, including the upazila list that loads after the district
- JSC / Class 8 (for posts that ask for it), SSC, HSC, graduation and master's
- More than one job experience
- Photo (300x300) and signature (300x80), resized before they are attached

After filling, the popup lists every field it could not fill.

## What it leaves to you

- CAPTCHA and the final submit
- "Other" text boxes
- The declaration box and "Other Qualifications" questions, unless you turn them on in the popup

Check every field before you submit.

## Install

1. Open the [download page](https://nazmussakib247.github.io/teletalk-autofiller/) in Google Chrome on a computer and click the green button.
2. Make a new folder in the window that opens and select it. The files are saved there, with nothing to unzip.
3. Open `chrome://extensions` and turn on Developer mode.
4. Click Load unpacked and select that folder. Keep the folder, the extension runs from it.

The download page has the same steps in Bangla.

## Use

![Extension popup with sample data](docs/screenshot.png)

1. Click the extension icon, enter your details and click Save Profile.
2. Open an application form on a `teletalk.com.bd` site and wait for it to finish loading.
3. Click the icon again and click Fill Current Form.
4. Check the form, type the CAPTCHA and submit it yourself.

If the popup closes while you choose a photo, use the "Open in a tab" button.

## Privacy

The profile is stored on your computer with `chrome.storage.local`. It is not encrypted, so avoid saving it on a shared computer. The extension does not send it to any server and only runs on `teletalk.com.bd`. See [PRIVACY.md](PRIVACY.md).

## How it works

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 setup, limited to `teletalk.com.bd` |
| `popup.html`, `popup.js` | Profile form, storage and image resizing |
| `content.js` | Finds the fields on the page and fills them |
| `index.html` | Download page, not part of the extension |

Fields are matched by name or id first, then by label. Dropdowns are matched on the exact text before anything looser, so "Male" does not select "Female". Older spellings such as Jessore and Comilla match Jashore and Cumilla.

It is plain JavaScript with no dependencies or build step.

## Built with

- JavaScript, HTML and CSS
- Chrome Extensions API, Manifest V3: content script, messaging and `chrome.storage`
- Canvas API for resizing the photo and signature
- File System Access API for saving the extension folder from the download page
- GitHub Pages for hosting the download page

## Testing

In December 2026 the fill code was run on 8 live application forms from LGED, SBC and BRRI with sample data, without submitting. The photo and signature upload page was only tested on a local copy. Forms differ between posts, so some fields may still need to be filled by hand.

## Author

Nazmus Sakib, [LinkedIn](https://linkedin.com/in/nazmussakib247)
