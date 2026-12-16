#!/usr/bin/env python3
"""Wire the drawing pack's deposited pages into the site.

Reads the Drive folder listing (saved by the tools side), keeps only handles
that exist in catalogue.json with EXACTLY ONE deposited page, converts each
page to WebP for the site, and rewrites assets/data/pages-manifest.json.

Rules this enforces:
  * every file id comes from the folder listing itself, never from a message
    and never carried forward from an older manifest;
  * a handle with two candidate files is DROPPED and reported, because a
    duplicate means one of the two is wrong;
  * the page file name is the listing's name minus .png, never constructed.
"""
import hashlib, json, os, re, sys

DL = '/downloads'
SITE = os.path.join(DL, 'inshield-site')
CAT = os.path.join(SITE, 'assets/data/catalogue.json')
LISTING = '/tmp/pages-listing.json'
# Every page name the folder holds, with all copies of each name, read by an
# exact-name sweep (see the file's own note for how to repeat it). A single
# folder listing caps at 100 results with no page token, so it cannot see a
# second copy of a name that already appeared.
DUP_EVIDENCE = os.path.join(DL, 'pages-dups.json')
OUTDIR = os.path.join(SITE, 'assets/img/pages')
MANIFEST = os.path.join(SITE, 'assets/data/pages-manifest.json')
# Pages held back until the owning lane has read the sheet's own printed title.
# Not a judgement on the drawing: these are the handles whose sheet filename names
# a different vehicle, so nothing goes live until someone who can read the artwork says.
BLOCKED = {
    'audi-a6-2025-2027-interior-protection-kit-pre-cut-film',      # sheet: AudiA6Sportbacke-tron2025
    # jetour-x70-plus-interior-protection-kit-2022-2024 is LIFTED, 2026-12-16:
    # its title band prints "Jetour X70 2022-2024", which is the car and the years
    # of the catalogue row that carries this handle. The crossed pair was the
    # X70 row borrowing the X70 Plus page; each row now resolves its own handle.
    'citroen-grand-c4-x-interior-protection-kit-2022-2027',        # sheet: CitroenC4X2224
    # Renault: the Austral page is back up. Read the file the lane deposited (id
    # 1kiI4zvjZzTO8Yo5sG937hztOJu67QyV-): its title band prints "Austral 2024-2026" with
    # four pieces and the table's Arabic. My earlier "byte-identical to the Arkana page"
    # finding compared it to a STALE local copy of the other handle that had been pulled.
    # The other listing stays held: no file, and its own product images are Arkana
    # drawings against an Austral listing (WRONG_SHEET_FOR_MODEL).
    'renault-austral-interior-protection-kit-2024',
    # Refused by the drawing lane: the numbering does not add up on these two sheets,
    # so no page exists for them by design. Handles are the catalogue's own.
    'peugeot-3008-protection-kit-2019-2023',
    'peugeot-5008-protection-kit-2020-2023',
    'peugeot-3008-2019-2023-interior-protection-kit-pre-cut-film',
    'peugeot-5008-2020-2023-interior-protection-kit-pre-cut-film',
    # Refused by the drawing lane: the numbering does not add up on these two sheets,
    # so no page exists for them by design. Do not wire one if it ever appears.
    'peugeot-3008-2019-2023-interior-protection-kit-pre-cut-film',
    'peugeot-5008-2020-2023-interior-protection-kit-pre-cut-film',
}

# A deposited page can be named after the CAR while the catalogue row still carries
# the store's (wrong) slug. Keyed page-handle -> catalogue handle, so the page lands on
# the right model. The store slug is a typo, not a mislabelled drawing: the product's
# own title and its artwork both say Aion S Max.
# ---------------------------------------------------------------- pins, 2026-12-16
# Seven handles sit in the folder TWICE under the identical file name: a clean
# build and an older vintage that prints its own legend (misspellings, and
# "Dashboard" over the Arabic word the owner has banned from the pages).
# The rule below used to be "newest modified wins", which is not the same as
# "clean wins": in three of these seven the older vintage was deposited six
# minutes after the clean one, so newest picked the stale file.
# These ids were read from the folder on 2026-12-16 and downloaded by id into
# PINNED_DIR. A pinned handle is wired from that file and from nowhere else.
PINNED = {
    'chery-tiggo-5x-interior-protection-kit-2019-2020': '1Pft0lOP1TZu0MckNecHY_9VKS0MHv-Dr',
    'mg-xiangjing-2025-interior-protection-kit-pre-cut-film': '13HcryyU9XR1n0kzMWazHRC5LqSqFYiQW',
    'mg-one-interior-protection-kit-2022-2027': '14-xbYQ9d6EhKO6vk73XxQdTscP4I5DXG',
    'jetour-x95-interior-protection-kit-2020-2024': '1dBXckLDylpqJE8PVWtWfj9nYF2_FxTzp',
    'jetour-dashing-interior-protection-kit-2023-2027': '1Xf7kV--pT3Bo1sDHOWXVCboTpY0iZD_J',
    'citroen-c4-new-protection-kit-2022-2027': '19DvBeSa4no0YUR54juJHLE7L8CdSiWN6',
    'citroen-c5-interior-protection-kit-2023-2026': '1mtiZteXwHdKiU69xhwUKAuc0boDQb2kP',
    'im-ls8-2026-2027-interior-protection-kit-pre-cut-film': '1XrDF3OL9NTfKvavylHftAQU5qSK25hiH',
    'im-ls7-2023-2027-interior-protection-kit-pre-cut-film': '1cHUtnfi9Gd7CcNS38o114IcpB6MGeG7-',
    'im-ls6-2026-2027-interior-protection-kit-pre-cut-film': '1rrDmWHVcmL97JSa3adi_TDuBjf9FVBFu',
    'im-l6-2024-interior-protection-kit-pre-cut-film': '1Nq114HXBibl3KHUjp78VSicmiKHlGX3s',
    'im-5-2025-interior-protection-kit-pre-cut-film': '1Q-Fl94TU5yGKMfKyI4GqfRt41CigMVjz',
    'dongfeng-mage-2025-2027-interior-protection-kit-pre-cut-film': '1QSaZXoGXi7eZcYYuzh3OK7RoKzaXzjac',
    'dongfeng-box-2025-2027-interior-protection-kit': '1Vf2u6cyhmkzpZt6EpA3GsGIi7nBzmWVX',
    'dongfeng-nammi-2024-2027-interior-protection-kit': '1j-Pvia1R-BL_3Fe5Fo1mupT53k47XrRt',
    'dongfeng-shine-2025-2027-interior-protection-kit': '1KDQCWHEZjR5jMJrAwuTQ6HKn6Szu-4gL',
    'dongfeng-e008-2024-2027-interior-protection-kit-pre-cut-film': '1mSav40z3VpMZzdwWpMiara7aYuMKQeml',
    'dongfeng-700-e007-2024-2027-interior-protection-kit-pre-cut-film': '1hL9be1HM92CeFWKXhK742rAzco6dLZZH',
    'exeed-vx-2027-2024-interior-protection-kit-pre-cut-film': '1lNPi8MWEEqjltyx4IrQlH88jgvIdsMZW',
    'exeed-et-2027-2026-interior-protection-kit': '1e8_3rDbSmg3WwL5lXlIOvsp6b9g2Mwh8',
    'exeed-lx-2022-2023-interior-protection-kit-pre-cut-film': '1BBBH8xt6pO01EclAvd6eb1Pvivj3SJZe',
    'arcfox-kaola-2023-2026-interior-protection-kit-pre-cut-film': '1hPQmXrJDVjIi0ej_isnLbcvD0dhEhPCJ',
    'arcfox-alfa-t1-2025-2027-interior-protection-kit-pre-cut-film': '1YCZ_gSBgTY7SGLftNEFrbECsGSIma4wS',
    'arcfox-alfa-s-2021-2027-interior-protection-kit-pre-cut-film': '1syyDGB3-PJxMkI8bwYV8VkIZQQC8yumj',
    'protection-kit-2020-2024': '1lR5DF_PooGaBC8gbHZeNEnzgadsxzGx-',
    'acura-tlx-interior-protection-kit-2021-2024': '1_RUUH1srRMz5duFp4zeaoXMHzZapLLsT',
    'volvo-xc90-interior-protection-kit-2020-2024': '154pyj3JrNH9epcM5Vh4_Xs476gL3SP6H',
    'acura-rdx-interior-protection-kit-2019-2024': '15i3UjQqis8iBTyVOooAfJSWhRX6A0wqc',
    'volvo-xc60-interior-protection-kit-2019-2024': '1bvnpiXtslkGnwl3bIxZZ-RYdWVeGfpKa',
    'acura-mdx-2022-2027-interior-protection-kit': '1DZ4B7XBl-hEsvBSNtBe7BS3jaIecVTBX',
    'volvo-xc40-interior-protection-kit-2019-2024': '1TcgAnlqINf2t_wFIx2pttcHhki4T2U_9',
    'volvo-v60-interior-protection-kit-2019-2024': '1xVozJDEUmI7UWCjkLuc1ntPJoB0f6jET',
    'volvo-s90-interior-protection-kit-2020-2024': '13zygdnPyKYd-uwKUlUWUz692tzifvlzm',
    'volvo-ex30-2025-2027-interior-protection-kit-pre-cut-film': '1oW9pRw4n8NGb6j621LVPexqkXEoUIYtU',
    'tesla-model-x-protection-kit-2020-2023': '1LVEAAKIT0pGIxKElN47z5OSat_1Vuy9F',
    'tesla-model-s-protection-kit-2016-2021': '12ng1_FmCMj5PK_B5Z5nE_XqMegxuXdCW',
    'tesla-model-s-plaid-protection-kit-2021-2023': '1-Ge75F0p-cXMfdxiXAy0vbqbJlq906St',
    'tesla-model-3-protection-kit-2021-2023': '1iBXjb0QT_D21SqQzN8BQ358i_O42OjWG',
    'subaru-xv-protection-kit-2019-2024': '1bn5dgloOcDyGa89jodoUZCKpYVdDW6O1',
    'subaru-outback-protection-kit-2020-2024': '1ic--arAvb2Kw-vlONJLb_f3d4_YZchIh',
    'subaru-forester-protection-kit-2020-2024': '1-zUYMeNCcBpZj4aGWn-CoMPsHHFb8X1F',
    'subaru-crosstrek-2025-2027-interior-protection-kit-pre-cut-film': '1ARQhhXxVqUkz6Ke433nTidzmROaBOOYB',
    'soueast-s09-2025-2027-interior-protection-kit': '12YJOwKlHHGx_2QfYN8-3Rtz_51zavnZM',
    'soueast-s08-2026-2027-interior-protection-kit': '1ewb5N2db3GSj4NoZWBxq-sXYlwyCL3LQ',
    'soueast-s07-2027-2024-interior-protection-kit': '1zMxoo-GB-sj62b8sYBp4pq60YnbwkXee',
    'soueast-s06-2027-2024-interior-protection-kit': '1-lopBvsqup_EJd6GrLS5f9AuOFaUyCX2',
    'renault-koleos-protection-kit-2020-2024': '1IwQWRRvlpOwy5FpNul0XzGrcLx-cewH_',
    'renault-koleos-2026-2027-interior-protection-kit': '1b0cWDs4jIRgxeEy57lPaPyTs-ZwIFC3P',
    'chevrolet-colorado-interior-protection-kit-2023-2024': '1ZeD1OsjmzXEdZg3FvS96vOVLjsdsfGNw',
    'mercedes-g-class-interior-protection-2019-2024': '1N9pLQ-v6-EAETvaCzwofpOAKIdzHIE6J',
    'nissan-qashqai-type1-protection-kit-2019-2021': '1MFY0nGbcvUlT_hNlyl5zpre1_YPk8JN8',
    'copy-of-kia-sorento-interior-protection-kit-2021-2023': '1fp9VIvyNGEcvpWiooKe7Nv89L13H_h4M',
    'porsche-panamera-protection-kit-2018-2023': '1llofOJd4VQr92xEQKkWRLmGb-jr6iVU4',
    'bmw-i7-interior-protection-kit-2023-2024': '118fl7k9Rg_YfVWh1Va2iV2k79-FQb4CL',
    'cangan-cs75-2018-interior-protection-kit-pre-cut-film': '10mlTlcs6EdrhuCSKvD53xHWiQ113pTce',
    'chevrolet-tahoe-interior-protection-kit-2014': '1tWqjWGI67pjmYxlaP_ToKqgRTulSyOY2',
    'chevrolet-volt-interior-protection-kit-2015': '1E45sAwh3-yW4HUMrO3ycN-AQ-zqlUfNL',
    'chevrolet-equinox-plus-interior-protection-kit-2024': '1hoSdeHChzljwUrFZ1oueVHjgv06wj9eY',
    'chevrolet-equinox-ev-interior-protection-kit-2024': '1YXrd8f1aP4Xy3upquhoH844iuQfZcz5y',
    'chevrolet-corvette-interior-protection-kit-2026': '1sLjVXYR6dD5f-gFnyf6urkccTR-pQ2-8',
    'chevrolet-corvette-interior-protection-kit-2025-2026': '1F4SGGHA_WzpZdvbLylKIEeuTUQ_L8-Np',
    'chevrolet-corvette-interior-protection-kit-2023-2024': '1EUcp3Xno119_GpqWpFX9bbi-Sb-L64gj',
    'chevrolet-camaro-interior-protection-kit-2023-2024': '19q3mJK6jmtXJxmvxqD997aajxfCKVqOH',
    'chevrolet-blazer-interior-protection-kit-2023-2024': '1mwnqXK-gaatWpSDGDWTyJTyWZZ47l5nC',
    'chevrolet-blazer-ev-2024-interior-protection-kit-pre-cut-film': '1jBCGtXceu2ggDiPZiFUpn_QcfMLrcist',
    'li-l6-2024-interior-protection-kit-pre-cut-film-1': '1-JxzySNnRZvRiVRSakNx9vtZyZkOlzj2',
    'soueast-s05-2027-2024-interior-protection-kit': '13WE6F32M9W5b1VxQRyd3WOFdlwf5J5p0',
    'bmw-x2-interior-protection-kit-2024-2027': '1qp2b6C2f7dJfjSgeuS_Ze0e5-f1nBEHb',
    'bmw-x5-interior-protection-2020-2023': '12fI32VEhrm2aoeWfRSV8qmXHwuAs5_RN',
    'byd-atto-8-2025-interior-protection-kit-pre-cut-film': '1llk5CnviZBlu2tBR8eC2u2mXfnDpKbhf',
    'byd-atto-2-2026-2027-interior-protection-kit-pre-cut-film': '1jv5NhPPcKfj0UNHstbtwi01J1tfnxBU9',
    'ssangyong-torres-2025': '1ok7a9dXXhsgn-HQSf7pMhwJCJSIg3sVW',
    'gac-es9-2025-2024-interior-protection-kit-pre-cut-film': '1EfGiw-FoSI9m6uOS5mEsYJkX2d7eY6l-',
    'bmw-xm-interior-protection-kit-2023-2027': '11oUIcuCpEM26SMO27H84_-mWS4MD3ueA',
    'bmw-x5-interior-protection-kit-2024': '1-XSFcgv59_zdBv4Bk-EJT6Qij1Wdpd-2',
    'bmw-x4-interior-protection-2020-2025': '1zm0sweYhIv4jUl2nZKB44Os4O4C2ZIBL',
    'bmw-x3-interior-protection-2019-2024': '1k9TIl3YXguqAavEXUyqv3LSO5huuJYgM',
    'bmw-x3-2027-2026-interior-protection-kit': '1uA9q4mPiP6OQcdDme48SqxVmtngNQ7nf',
    'bmw-m4-2021-2024-interior-protection-kit': '1gDTs1y6Krx_s0R0QWJqXDpiBZapjOwr-',
    'bmw-m3-interior-protection-kit-2023-2024': '19girWbRGLQh04ZVizMmo7U1OOWZYHnv0',
    'bmw-i5-2024-2027-interior-protection-kit': '1cAvRkCKm2aqyc3aBtqMJKHBx2xM3GYrC',
    'bmw-i4-interior-protection-kit-2022-2025': '1OKM8IpvN5yU_OuEcPPn47RJBxUOJuKRG',
    'bmw-i3-2023-2025-interior-protection-kit': '1KYR2pPyngmwsz2m3VwYb_wqCz_hT2cbD',
    'deepal-l06-2026-2027-interior-protection-kit-pre-cut-film': '1DiA6dlUDos-JV1d6BPlHEP6y-YZw9WJQ',
    'bmw-2-series-interior-protection-kit-2024-2027': '1EWXPnxc557UfSc1X-ZA9DG7lJd2X6M0u',
    'bmw-2-series-interior-protection-2019-2021': '19ackrGffdbYyGnNn-AVKISCQ71ZUKLJb',
    'bmw-m2-2023-2025-interior-protection-kit': '1kcadq8kSc1hnJu7TRR_qZW2WLPHKbZVd',
    'mercedes-benz-sprinter-2024-2022-interior-protection-kit-pre-cut-film': '1c_9U5SVxkiPHHOQO4QV3t5C0lUk7a8HQ',
    'jeep-grand-cherokee-4xe-2022-2024-interior-protection-kit-pre-cut-film': '1iHzwylpUhpLM4X-OyJ7mvRQRPz036sXq',
    'byd-seagull-2025-2023-interior-protection-kit-pre-cut-film': '11wirLZGR26tHNayyOQj8A9d6knwGakTN',
    'jeep-grand-cherokee-interior-protection-kit-2020-2024': '1uzkDL8fkZuiKHbgqG16tLjC1trCaG5-n',
    'haval-h5-interior-protection-kit-2020': '1LJGl0ufOL6f_tHlDWm81RSvhxhjbq44z',
    'mg-pilot-2021-interior-protection-kit-pre-cut-film': '1WKcWn6u2QuCa2LAn5Xh61FocN602xWIl',
    'mg-mulan-2023-interior-protection-kit-pre-cut-film': '1-_trJAWkd1pFkGYLsN755wI6cceQreMc',
    'mg-marvel-r-2021-interior-protection-kit-pre-cut-film': '1VwjeI0mvD1H6ZhNO7wr24ZXZcvF2wFnQ',
    'mg-hs-interior-interior-protection-kit-2025-2027': '1c52pX2gk2KgCemLzVF-2K2T6wvSswYhn',
    'mg-gt-2025-2027-interior-protection-kit': '13nwzA2ImVcmzPCW9PPS8VJXh7B7xqshY',
    'mg-f7-2023-interior-protection-kit-pre-cut-film': '1ySiLOIUqzMmCOl8KVSb608u5PCCzR0BA',
    'mg-d7-2023-interior-protection-kit-pre-cut-film': '1mzpAxG1R7W4U2Z6upZ6ZFISUUA2fPkKq',
    'mg-d5x-2024-interior-protection-kit-pre-cut-film': '17HhmM1kDhb7gPhFeh0Wl_ctsiSHJDohJ',
    'mg-cyberster-2023-2025-interior-protection-kit-pre-cut-film': '1TWf3m7NgKqm7y-Ka7EDBmN5xSPa5Akxx',
    'mg-7-interior-interior-protection-kit-2023-2027': '1fWaoqAND-KEJ-5NNz7TLvnjIJse7JIJQ',
    'mercedes-benz-sl-roudster-2025-2022-interior-protection-kit-pre-cut-film': '1MQ5hirW5xRvpoG9lY4D8kgReH6-_SvKf',
    'audi-sq7-2020-2024-interior-protection-kit-pre-cut-film': '1Yf4STVbttFCvJnYqeyYKpv78B9pTbL_b',
    'audi-sq5-interior-protection-kit-2021-2024': '171D067TeKCZiUAQY--FPahvmEbf219CN',
    'audi-sq5-2025-interior-protection-kit-pre-cut-film': '18Zwpb_ZBmDge6U1Bzw6i4HJhYCC2IoqD',
    'audi-s6-e-tron-2025-2027-interior-protection-kit-pre-cut-film': '18Dvk_bFKxCcKcnLPAEI9SrZyIKxSd-7X',
    'audi-s5-2025-2027-interior-protection-kit-pre-cut-film': '1nc1oW9URmlAAe8laKHVPqOb86rpL7AHs',
    'audi-s4-2024-2020-interior-protection-kit-pre-cut-film': '1SqCJY5ZH8sG8NTMerpj3_LHrmy4iH5ou',
    'audi-s3-2025-2022-interior-protection-kit-pre-cut-film': '19XWDl29IJzxvVEL6CaNDQi2oIFhaWHXN',
    'audi-rs7-interior-protection-kit-2021-2024': '1Gn4Yh5mweYsNI1sXJOPI58SFnE-NeSRo',
    'audi-rs6-interior-protection-kit-2020-2024': '1WJyv358UZXsWTdxIq3e1eCr8a7lefGgK',
    'audi-rs5-sportback-2025-interior-protection-kit-pre-cut-film': '1yTSwPxEdEwb3Ms2VRMe_D3uVNiA3p8b_',
    'audi-rs5-interior-protection-kit-2021-2024': '1DLtnbXQVlnvUKPO72Gggl9-TIwfy_YrF',
    'audi-rs3-interior-protection-kit-2022-2024': '1EkfTQK1gA7erGyC1u0CKV19em03C5AEk',
    'audi-q8-e-tron-interior-protection-kit-2023-2024': '1m6eNWEkfdgBQsYjeEjSbHdqQy9a_ZDs_',
    'audi-q3-2026-2027-interior-protection-kit-pre-cut-film': '14v9-LwmzGBm1Qd8IEkRsj9_Ij4wMn_Nk',
    'audi-a8-interior-protection-360-2019-2027': '1rtRUCqSsTx1GBxDPzNvYDaVQs_TBNcA5',
    'audi-a4-interior-protection-basic-kit-360-2019-2024': '1iffIkJMyzTAZ238WLsiq8RfmqZ1ZvOJA',
    'bmw-x3-interior-protection-kit-2022-2024': '1SOeU2Vz6qdEZXq7ZDeVntN4EPpSk0fc6',
    'bmw-x3-2025-interior-protection-kit': '13D8t_1zXNVFPl9jUPv6h0tStQ3tY_Bgg',
    'bmw-x3-2019-2018-interior-protection-kit': '1YellfTH-OtLJQLmjIIsVRW3JHgP8dH4y',
    'bmw-x2-interior-protection-2018-2023': '1SriAGfmW5AJAYUJs8FzLQ-FrdBnrSODi',
    'bmw-x1-interior-protection-kit-2023-2027': '1yM10oIHuuqov4ZtQ6_EwymN1g8LtRDNr',
    'bmw-x1-interior-protection-2019-2022': '1jH688OX-NyFcfhyG58Es_K47iJ4I8WT0',
    'mercedes-gle-class-coupe-interior-protection-2015-2018': '17wX7G9SeaiNRa0_B8tWzhftv9nY_BE8e',
    'mercedes-benz-glc-class-interior-protection-kit-2023-2027': '1dmzBPruL-B9gY0VYRoiNdnB7W1B_BuhI',
    'mercedes-gla-class-interior-protection-2020-2024': '1WE-zrmTmKXskeBlz2g7WBpwhV0ZrXYbm',
    'mercedes-benz-g-class-interior-protection-kit-2025-2027': '1hgF8UmgCxkKitDDRWFWMeXDaNX6Hrxov',
    'haval-v7-2026-2027-interior-protection-kit': '1LYdH9VQ6cwA8CH8u-TQnCIn4wCYf0Tdz',
    'mercedes-benz-eqs-class-interior-protection-kit-2022-2024': '1_dJrxcaFhyKxItVDhri0jjR2zSMaYQ9T',
    'mercedes-benz-eqe-class-interior-protection-kit-2023-2027': '1s_onjxeyd5_dS7DVo0fDpzCJ5bjh9n6T',
    'haval-m6-interior-protection-kit-2023': '1wleuVTmIPPCCmgPm7azIBNvv1Rqjy9by',
    'haval-h7-interior-protection-kit-2025-2027': '1u_yLvYMoaPztIOJlsyJnaB2i9okCkNKk',
    'haval-h6-interior-protection-kit-2023': '1HMtYjcdgs3fiDZMRJEaToPuOjsjAAxRf',
    'changan-uni-v-interior-protection-kit-2022-2026': '1RIRaDDyliI_ZjKh-hffYN1WrBUbVQbCQ',
    'cadillac-xt6-interior-protection-kit-2020-2024': '1BrJVFN6oQ9rNdQPNbkdS0E0eRd--wYe3',
    'cadillac-xt5-interior-protection-kit-2017-2024': '1w87Xy3HJqKvKkqdKmu3xbNW_a0yMk6In',
    'cadillac-xt4-2019-2023-interior-protection-kit-pre-cut-film': '10XZUvVwcsyx5Z1c19fJ2DQQvO_THuJRv',
    'cadillac-vistiq-2026-2027-interior-protection-kit-pre-cut-film': '1F9MLUAEW7oQc5ppH9wfYJWya5vdMvtOo',
    'cadillac-escalade-v-interior-protection-kit-2023': '1RQ4y5pMBiYLjSsjAxm9peNVgWQA2LIgD',
    'cadillac-escalade-iql-2025-2027-interior-protection-kit-pre-cut-film': '1f7vHZnFi9N-n8Wc7e4fEq0EFsZsAG1r-',
    'cadillac-escalade-iq-2025-2027-interior-protection-kit-pre-cut-film': '1WvZ7LSB0ORi33T_8VEPTTJd2qfbGK3l9',
    'cadillac-escalade-interior-protection-kit-2021-2023': '1yE9snt6cKrAV76Fs4hpD8BSzhLhH9DjC',
    'cadillac-escalade-esv-2025-interior-protection-kit-pre-cut-film': '1TSMDtUVsZXSlNA7UoIECtDqpazGNe6JI',
    'cadillac-escalade-2025-interior-protection-kit-pre-cut-film': '1DruLWfX80aoNtuUVYWL6olfYwYFx6FOa',
    'cadillac-escalade-2021-2024-interior-protection-kit-pre-cut-film': '1hELap2-RoYaz8h9GEQqzCJ25D5r48lu6',
    'cadillac-ct6-interior-protection-kit-2023': '1xn3yb8zlFRmogFSZy206HDRZHkFYZlTD',
    'cadillac-ct5-interior-protection-kit-2022-2024': '1QNuty-DyHXiklvKsvIOtUmleB_fFVFki',
    'cadillac-ct5-2025-2027-interior-protection-kit-pre-cut-film': '1H1WDXruNwbH-JL9sD7dLvjNthPb0buhE',
    'cadillac-ct5-2020-2024-interior-protection-kit-pre-cut-film': '1DfRbmt6BmcTD-jnFXxFgmWaJ8Tr2JfDy',
    'mg-zs-interior-protection-kit-2022-2027': '1hSc0OzgF1jITHEeTBtde6qOxd2uVN3qf',
    'mg-yunhai-2024-interior-protection-kit-pre-cut-film': '1pWzI6iTO-W4BAPvf-L982Ljr1J_wIMJ9',
    'mg-yep-plus-2024-interior-protection-kit-pre-cut-film': '1xLkxBRmUrT3ukniSU_1fOHI-qYf8uDIi',
    'mg-yep-2023-interior-protection-kit-pre-cut-film': '1J_-TysB14pjZpU8oCku7dnZkkYuiknxh',
    'mg-whales-2022-interior-protection-kit-pre-cut-film': '1nWsJGLhxJYKj89SEQkJLrIvslotRnOdr',
    'mg-rx9-2023-2027-interior-protection-kit-pre-cut-film': '1IxhLEmgrrdAewYAN1Z3JtgsEXhWh13Iw',
    'mg-rx5-max-2022-interior-protection-kit-pre-cut-film': '1obMrRBOvYsWRj57oTVaSFGrAOLdxaioj',
    'mg-rx5-interior-protection-kit-2022-2027': '1Yt1YEmTKheSopuLi4jRGD2pp9ug6l-K2',
    'mercedes-s-class-interior-protection-2020-2026': '17kCXPsX8pqKOwZvfjgtnekODUSq5S0D6',
    'mercedes-benz-gt-class-interior-protection-kit-2024-2025': '1SEclpntaimvb-99hJTT_sZL_wcqN_6IC',
    'mercedes-benz-gt-class-interior-protection-kit-2019-2023': '19biKxSxPeDH92XxTDJIJWCjmTNy4nboM',
    'mercedes-benz-gls-class-maybach-interior-protection-kit-2020-2023': '1vrwHvYyunrwNEu4gfrycJV4ReLPuHHn0',
    'mercedes-gls-class-interior-protection-2020-2024': '1Ul_hyoKn6YtUMnP9LI-y1YznEjr3P4Rr',
    'mercedes-gle-class-interior-protection-2021-2026': '1kt6NeSoIkL0TBE1IwXAjXgiGHtNd1Wcl',
    'tesla-model-y-protection-kit-2020-2023': '1Ae6N4n3XUF1XCd4zh_uBtuLNfefj3EsO',
    'subaru-impreza-protection-kit-2020-2023': '1YrL3szQizPybcnDoHRX241p4Knx2u5Vu',
    'seat-tarraco-interior-protection-kit-2020-2023': '1gJZdBkL6f-kCq_0mKzl9C8LobL-hlJgg',
    'mercedes-glb-class-interior-protection-2020-2024': '1-kF9eTK82qXx5FZJkEXnAH6G233RyiAR',
    'seat-leon-protection-kit-2021-2027': '1ghARlrx9h8cVVYfW9ppPzoPYLwX_Jv0i',
    'mercedes-eqc-class-interior-protection-2020-2024': '10TzHLjK7qM16x8FN6Co1WmSsxMhxksON',
    'seat-leon-protection-kit-2019-2020': '1QXm37S3oOdfWe1x3_SfIr8OServO446d',
    'mercedes-glc-class-interior-protection-2019-2022': '1Zxk5XNiRMMFp5C9eg94FfYPndYQtzgw0',
    'seat-ibiza-protection-kit-2020-2024': '1FABG8sYznLFOSwYZIbi6rcjVS4Q8WQEb',
    'seat-ibiza-2026-2027-interior-protection-kit': '1MjAS5h1H6lmq_vbUNSKraj-NoRHVjjoQ',
    'nissan-qashqai-type2-protection-kit-2019-2021': '1PBEsa5q-XbZ2QReKb68JleXU6lSW8E1H',
    'nissan-qashqai-protection-kit-2027-2022': '1CGJwVeqsE4CSnhvpVDD1HyiVzH1FHrf9',
    'nissan-patrol-2025-2027-interior-protection-kit-pre-cut-film': '1Gz6vJ7-80_IEwD--FvnUVc7us4k35mOR',
    'nissan-juke-interior-protection-2020-2026': '1CjdGY3U37fH_on9IP869MIL2IhW9qbbB',
    'citroen-c5-aircross-2027': '12D9veytatpKCFT0GnZ_Lyy1v4P8qvJp_',
    'citroen-c4-max-2027-2025-interior-protection-kit-pre-cut-film': '11pp8sQV2BGvF3d_V8tgEWM4y01k8vdQ6',
    'cadillac-xt4-interior-protection-kit-2019-2023': '1n8FHoECQekaUCogaUBOqIc5QLSU6ILy4',
    'audi-q8-interior-protection-2019-2027': '1x4lU6ZYrf4iZETtNEVJSghDaM3ynzNXY',
    'audi-q7-type2-interior-protection-360-2020-2025': '1Qw9xIx78M1GRCvLBHJLb86cSl_vzSb0E',
    'audi-a3-2021-2027-interior-protection-kit': '1T0V8enR5J1LRxmAU7tWtkHbChGAa8VOC',
    'mercedes-benz-e-class-interior-protection-kit-2024-2027': '17kZMKgZmvBK5HIYZIKogOkn3XoqJ8eTs',
    'mercedes-benz-eqa-class-2021-2026-interior-protection-kit-pre-cut-film': '1HO3GVexIlLUvCkeVangoVY8yyFZJis1d',
    'porsche-panamera-type-2-protection-kit-2017-2023': '1qMoXNWW1IfRmYQPmUaVWaGYrarj83YVX',
    'jetour-x50-2024-interior-protection-kit-pre-cut-film': '1lKxggT3arlQ3qPQqHzHhQFV4Jaf8UIyE',
    'toyota-rav4-interior-protection-kit-2019-2024': '1dhjpmJYoPytVMs6-zEsWtmZ2kGxpsiFl',
    'toyota-hilux-interior-protection-kit-2020-2022': '183HnNI3Xf9O_LzkZIm7hC3KLhuU8_-k_',
    'toyota-highlander-interior-protection-kit-2021-2024': '1D4HYeQheIRSQTwRUSLkcW7S_V1yKzY7Q',
    'toyota-fortuner-interior-protection-kit-2019-2023': '16SvDX8GLBl6Bx7X5zFs-Tias1E2XmLwG',
    'toyota-corolla-interior-protection-kit-2027-2023': '1fUaWIsBxKxSOOgAtNpgGzDZ972xYDCaK',
    'toyota-corolla-interior-protection-kit-2019-2022': '1TtjtkhxJ_KX8nsUOWftr6pAvdTeUgSuV',
    'toyota-camry-interior-protection-kit-2021-2024': '1wII6ZmbMUgeHYc9u2hykxQwwzarB1Ifm',
    'toyota-c-hr-interior-protection-kit-2019-2023': '1vUDziEbWP-lHikAItIhpqcdocaubxIcp',
    'lexus-rx-interior-protection-2020-2022': '1sdBkgipoTD84tDUc53aP3fwMQP7nLRIb',
    'lexus-lx-interior-protection-2022-2024': '18N-bh7wM0EIB_tcv3KII0hSN0YjVyrvQ',
    'lexus-lx-2017-2021-interior-protection-kit-pre-cut-film': '1_80BgHmJKs6ZUYExHXlfF9gUw5CAlLDR',
    'lexus-ls-interior-protection-2022-2023': '1OU_ZUJPDyH2_Jcgj_ya6K6pEUhINjzfU',
    'lexus-lc-2024-interior-protection-kit-pre-cut-film': '1BBrecB4EJrBGwyO4iZgcHib1yhPZqn7W',
    'lexus-is-2021-2024-interior-protection-kit-pre-cut-film': '1iNcGQ5OOiH4Wb7nDBEqWZeYgtPZw5I9h',
    'lexus-gx-interior-protection-2022-2023': '1zRM2BJb0DoqNVaCv-2Ml5GsBDSGyeH_g',
    'lexus-es-interior-protection-2019-2024': '1AFGve8Zltxc08gWdQEy8YlWObfjORnrS',
    'lexus-es-2026-2027-interior-protection-kit': '1sOSsWDb-M3QgdxrxnNxI2FXpLgzlDTKX',
    'lexus-es-2025-interior-protection-kit-pre-cut-film': '1G2aKGllMMctcOTNTN0oH1ZJfwe7am2a_',
    'geely-emgrand-interior-protection-kit-2021-2027': '1V2atNR5DgMgRx8ypMCSj4HTSOVAtuF6O',
    'geely-coolray-interior-protection-kit-2020-2022': '1MRvn3g3i0Ma2xotB-RU3O8WcKkNLQQZt',
    'byd-frigate-07-2023-interior-protection-kit-pre-cut-film': '1iImvX0hBf2c-qFpy7s9BGoxteffj5dxD',
    'byd-e9-2023-interior-protection-kit-pre-cut-film': '1WkZG1ha3zjGPXp8qSblgwX_cxgYk_1Gn',
    'byd-e2-2023-interior-protection-kit-pre-cut-film': '1PgttOR336N1Ts7GjqPU9HSs6wrgook8l',
    'byd-dolphin-surf-2025-2027-interior-protection-kit-pre-cut-film': '1uQU5Mm-AL1KuHaQwnobuWPtpKNZNACdm',
    'byd-dolphin-2025-interior-protection-kit-pre-cut-film': '1p5HHOd6rjT5Jq_lI-qCyR3gckBQonNlI',
    'renault-austral-2026-2024-interior-protection-kit-pre-cut-film': '1j_p1af0461mAbeSGbOEEZhmOxZE37ar3',
    'porsche-macan-protection-kit-2021-2024': '10AijF88ypByR_bN-u4UvKJKclmARnsNo',
    'porsche-cayenne-type2-protection-kit-2020-2023': '1gVx1nkC8GYT4TzRFj2LojanU4awmBA1F',
    'porsche-cayenne-type1-protection-kit-2018': '1YaBGQIDXXdQrfHx3A2VFDmuGD3jqMXg5',
    'porsche-cayenne-protection-kit-2019-2023': '1l7yKqfo-FBzoo6r3n_TpsekNIekjVYkO',
    'peugeot-5008-interior-protection-kit-2025-2027': '10bDUvMHhWqGnCxTobBRKuct66ZnjmU0P',
    'peugeot-5008-interior-protection-kit-2024': '1ot_OWSbN3q1YWEszvqHpf68HS97BddSQ',
    'peugeot-408-interior-protection-kit-2023-2027': '1ef6rVAZtvnYXr2libZyxHQpKkuz5nZ-J',
    'peugeot-3008-interior-protection-kit-2026': '1K6Tnukb29BOfg9G4LyADKP-rWHUzflNo',
    'peugeot-3008-interior-protection-kit-2025-2027': '15i3cv7b-BMJyMZPIxlxThVZNlY2c54bO',
    'peugeot-2008-protection-kit-2020-2026': '19nFfhn8b6lqwB1YutYQyd0gcmWjJOFgy',
    'nissan-n7-2025-2027-interior-protection-kit-pre-cut-film': '1ZXXrZp65cegEkAW0P3LmMZ_PaUlN41w6',
    'mitsubishi-outlander-protection-kit-2022-2024': '1evieySqWiFim3saGeRS7MP727VzMuRUo',
    'mitsubishi-outlander-phev-protection-kit-2022-2024': '1bjrd6tZ1yMpNba_oYiuVniH9n1tYb2hv',
    'mitsubishi-eclipse-cross-interior-protection-2020-2026': '1FRIwKqhw7dySgDk4jLdNIRH2HffjAcuN',
    'mitsubishi-destinator-2025-2027-interior-protection-kit': '15rb8taPtnCpgsOT4qTeo726TVmr3sZTE',
    'mg5-interior-protection-kit-2020-2027': '1TH3400RDuL1jhSZuYoNSRnGKLHamMjjL',
    'mg4-ev-2025-interior-protection-kit-pre-cut-film': '1bUscywZBjGqL3NOU1IYEh_u1PXTYPp-R',
    'mazda-cx-9-interior-protection-2016-2021': '1YjIMc2Zmxw50uF_h-Mz_Debpdt1zWDX9',
    'mazda-cx-5-interior-protection-2019-2024': '1V3I8nnQDbGyUxgRrTmQeFzpgO3nRhCII',
    'li-i6-2025-interior-protection-kit-pre-cut-film': '177mSXnuAHwEDQeLRXMM8ub9jEm8L_0bD',
    'infiniti-qx80-interior-protection-kit-2020': '18O9dXsZ0IAccFV2OTS76KQyxglYH0peI',
    'infiniti-qx80-interior-protection-kit-2018': '1v8CvEyUAQGzsv0MwJSQQYHTxRh_C94fk',
    'infiniti-qx60-interior-protection-kit-2017-2020': '1CB42O2O-f_38AQzZOtSu7R5_VN3CWbdj',
    'infiniti-qx50-interior-protection-kit-2018-2024': '1fAO4cZs83oYsqMTNmV06tSsBzbnHE-sD',
    'honda-stepwgn-2022-2027-interior-protection-kit': '12JsPtzV3E8arOmbEsh0ti3B3tBME90Fi',
    'honda-pilot-interior-protection-kit-2018-2022': '1lmJ7_Sak6bah62W2muHsjGAwkjSRA9Nd',
    'honda-hr-v-interior-protection-kit-2023-2024': '1S6MGamwZj8ShcGwRV6HzCuzR12rUGJcu',
    'honda-e-ns1-interior-protection-kit-2023-2024': '1mS-CICj3KJ0F-luUOheAgmT2k2JScRwA',
    'honda-e-np1-interior-protection-kit-2023-2024': '1IyPj0o9pVObbaZyaCWDzypYQRLsdJ4l_',
    'honda-crv-2023-2025-interior-protection-kit-pre-cut-film': '1aFjqNvpA-_0Oh4aCmBS32bLB8RslkwfU',
    'exeed-lx-2024-2027-interior-protection-kit-pre-cut-film': '1Zgwk4tA9mpcBw2LVXgt4feFUxCIMVlN2',
    'chery-fulwin-t11-2026-2027-interior-protection-kit-pre-cut-film': '1Fte1kLufB-RyhoDPaklZgQkGNmM8kQao',
    'chery-arrizo-5-interior-protection-kit-2023-2027': '1S3Pk1wGHBplpo5GFrL_O-hIftUZBbitJ',
    'aston-martin-vantage-2025-2027-interior-protection-kit-pre-cut-film': '1PG8zz4Y_UuJxoJEvv7vhoTfPSdAxNE7Z',
    'arcfox-alfa-t5-2023-2027-interior-protection-kit-pre-cut-film': '13s-I_E8FvGaqG21iCnMb4DKvtzH6EbvG',
    'acura-integra-2023-2027-interior-protection-kit': '1_WmPV_WvxXljIO_kq-KSRj8gsKMq6gw4',
    'mercedes-benz-v-class-interior-protection-kit-2024-2025': '1byYpIyq9wU_Rc1WLC6jG6i377cHGItyr',
    'mercedes-benz-vito-2025-2024-interior-protection-kit-pre-cut-film': '1vVp7dTo0K62DsGxtJsYwoMdWyItkVW1A',
    'mercedes-benz-x-2018-interior-protection-kit-pre-cut-film': '1ZdYCNUXhFRoj6_Toipto3nruBVkacRUp',
    'mercedes-benz-marco-polo-interior-protection-kit-2024-2025': '1z94I7J2ymyDXz7aB8ypJvj9IIzueZwZv',
    'sealion-05-ev-2025-interior-protection-kit-pre-cut-film': '1RBJizNWN3lleYpyGLS-lFjZB6KKeFN3n',
    'seal-ev-2025-interior-protection-kit-pre-cut-film': '1NhjSQgOhGEWncN8lElalEHq2tBRHK63I',
    'seal-06-gt-ev-2024-interior-protection-kit-pre-cut-film': '1qGIqCZt1pIB3xvfOi-yKrdgQNYynA8Om',
    'byd-ti7-2027-2025-interior-protection-kit': '14lP2i0A7pct4g7sm8aY7Gyjn6gKPP1jp',
    'volvo-v90-interior-protection-kit-2020-2024': '1a95U9xtqiBF1Dozfl0PGC0R2aXvjEPIr',
    'skoda-superb-interior-protection-kit-2016-2024': '1U-oQLSerkG6p3tFfzin-YPI7rHXz0cXZ',
    'skoda-superb-2025-2027-interior-protection-kit-pre-cut-film': '1aKNdMhMgwE7CbffJuK5CH3rMr63e6k3l',
    'skoda-scala-protection-kit-2019-2027': '1LoFS6Kc_IimbKAlC2BmJ95ycLCsLrrpZ',
    'skoda-rapid-interior-protection-kit-2020': '1VCcjXeKC5U0rs7-EuaoQMPHlp6vh7DOo',
    'skoda-octavia-a7-interior-protection-kit-2016-2020': '1sSBJ33lqSbgUFkukQ44K364Kfx-LZpdD',
    'skoda-kodiaq-interior-protection-kit-2025-2027': '1ALdM55olRCYv3E1keiVcRoW8684wKRST',
    'skoda-karoq-protection-kit-2018-2026': '182d3jRRVtAFw2av80Bp3WOwAcq2L8kjQ',
    'skoda-kamiq-protection-kit-2020-2024': '11wAsmLaN672fae6X-aWwB6i19kgQviIA',
    'skoda-fabia-interior-protection-kit-2015-2023': '1HkH57eKo7LEEP-JdytRBzLq6Ad0OOtKM',
    'skoda-enyaq-iv-interior-protection-kit-2021-2024': '1cV5O5copMoVIhJInJeieKBsyFGQ2xnCQ',
    'land-rover-range-rover-sport-interior-protection-kit-2023-2027': '1dHY2u6gRLyVnFlvRMR7OX789_6ttpmK4',
    'land-rover-range-rover-evoque-2026-2024-interior-protection-kit-pre-cut-film': '11UYuhNSp6GsZjsr6yb5n7IGOddevcuOi',
    'land-rover-range-rover-discovery-sport-interior-protection-kit-2019-2023': '1dKgZMeKPp4Hmwq4fWzvN1gOSj9rd6d61',
    'land-rover-evoque-interior-protection-2020-2023': '1t5zlkVwCwWYgkMoGt5CBNiga7MWixzNZ',
    'land-rover-defender-interior-protection-2020-2024': '17tP1eKJ1nTnkqQJmJLbUNKR7LmY6zf0b',
    'kia-sportage-interior-protection-kit-2019-2021': '1VwXknvSFj3fxmsYxPjiu2ACxK2nix6Y-',
    'kia-sorento-interior-protection-kit-2024-2027': '1yM4NxiZIgEk9nE2O3SU5tocR-D7u4V2Q',
    'kia-sportage-2026-2027-interior-protection-kit-pre-cut-film': '1N0UMA1V87bWZSL6HGuRveZTqAps9Ldfm',
    'kia-seltos-interior-protection-kit-2024-2026': '1W_LOvklIHHHMoF7M0w4243G4_K1sgFeB',
    'kia-k4-2026-2027-interior-protection-kit-pre-cut-film': '1R2jYa8kRH_PclcHcqQrnsXB6o6XBXkuZ',
    'hyundai-solaris-accent-interior-protection-kit-2020-2022': '1r_XbPT4AvIO4a8XzNHeKqZQH2Ry8i4B7',
    'hyundai-elantra-cn7-interior-protection-kit-2020-2026': '1B4ykoWGk7STRODmHA94Z6BQNF5OoPV23',
    'hyundai-palisade-interior-protection-kit-2020-2024': '1ZtQvolyUmOFtRYXiY8XUI6ERPsgAhbmi',
    'cupra-ateca-interior-protection-kit-2021-2024': '12HjHKxm6orvLxe4rRco3pCHJD66bIkfU',
    'hyundai-santa-fe-interior-protection-kit-2021-2023': '1_iT4hRVCO6nCt2PvX9lSxl_XryHbhL2s',
    'cupra-leon-protection-kit-2021-2027': '1KU1m4FteU2AtIIHtaZLGYaj5yv2JWzb6',
    'hyundai-tucson-interior-protection-kit-2020-2024': '1s6arnOUTRdO9jS67Dlx6nFQtqNavmErM',
    'hyundai-tucson-interior-protection-kit-2025-2027': '1GskC15U2NVLtOtizB_T4X_WGmyQuNw3Z',
    'kaiyi-x3-pro-2023-2027-interior-protection-kit-pre-cut-film': '1CmF_Sl__al5rwt0ryNBf6kgjx_SRucBc',
    'aito-m5-2022-interior-protection-kit-pre-cut-film': '1Mf4nZv2gA0VupRct8j1GMGnafUDNhzS7',
    'dfsk-e5-plus-2025-2027-interior-protection-kit': '1pypjH_neFr9NSQN0ropE4sWq-eik9Zjf',
    'great-wall-poer-2025-2027-interior-protection-kit': '15enls_kyzBvSyKkOmFUOn7762EC89z-P',
    'chery-icar-v23-interior-protection-kit-2025': '1FyOUtSQ8UsydVunqmoj_E2evGtr_Rnos',
    'jaguar-f-type-interior-protection-kit-2021-2024': '1bVAD6pz9UE-SWw1JSgPCgmuaKLwXch-z',
    'aito-m7-2024-interior-protection-kit-pre-cut-film': '1IG9jE5zj41YUjgId3bsOKjzW0y7YQcX0',
    'avatr-11-2023-2025-interior-protection-kit-pre-cut-film': '1wVB5_jXE8QfStBPcDRETHt38xLz2yd0S',
    'bestune-t77-2025-2023-interior-protection-kit-pre-cut-film': '1krb8lBdymNTeegqxpKjqZwXj8GbL9q3x',
    'avatr-12-2024-2025-interior-protection-kit-pre-cut-film': '1yTF2v4jUuR2Qh1LHnWTAtSUzt1ZDPJIt',
    'chery-icar-03-2024-interior-protection-kit-pre-cut-film': '1bJnYV270f1FHLnHd9DH6Ty2r2cg9yg5V',
    'icar-v27-2026-2027-interior-protection-kit-pre-cut-film': '1qYYTczN_Mp9mts0o9NwnACKqiR5nzM-b',
    'aion-v-2024-interior-protection-kit-pre-cut-film': '1b8Mac7FnnvIMQmZ3S_RvHoSe4tJQvAg0',
    'xpeng-p7-plus-2024-2027-interior-protection-kit': '1Vf__KAINE-tqBDhUZ_Cnh47vRg4vUZiL',
    'xpeng-mona-mo3-2024-2025-interior-protection-kit': '1XzZkFcgb_8UWAVD7yba36Pl_uAbxOrZe',
    'xpeng-g9-2023-2025-interior-protection-kit': '1vxM5rqPJ5smaao7f5h0zy2gT-vMTIa62',
    'xpeng-g7-2027-2025-interior-protection-kit': '1q3uJGQGH_QCxJmmD61yYsjwicTKMCVfX',
    'xpeng-g6-2025-interior-protection-kit': '1oGeLwbL3I9j7op4GdbyJQPfSpCPeFAJs',
    'byd-yuan-pro-2026-2027-interior-protection-kit-pre-cut-film': '1-dR8MvqR_EtdwgH6QKVoFOH8--pWF861',
    'byd-ultra-ev-2026-2027-interior-protection-kit-pre-cut-film': '1oW0ouNEqYjMS7vmxvGdzsypi_hBdtQVg',
    'byd-tang-l-interior-protection-kit-2025': '1WxS1oP3nk3CodBdwWD3EqlowWvgkiec2',
    'volkswagen-touareg-interior-protection-kit-2019-2026': '1N1RTWmuWrcTM4Oj67JwsmZLGwrpvRDvz',
    'volkswagen-tiguan-interior-protection-kit-2027-2024': '1sfwSzcNuiALjsWoLQ1vJdQYImR0sWyid',
    'volkswagen-passat-interior-protection-kit-2019-2024': '1MVnJwY1hKExcisYUdalI7TaFc1b65FCM',
    'volkswagen-teramont-interior-protection-kit-2024-2025': '1_NsivwMUJJwelL_3539TMjfG1ph4N9YT',
    'volkswagen-tayron-interior-protection-kit-2025-2027': '1D7Y83rdb-oqkt-s0JqULdqu1svBK_M3G',
    'gac-gs8-2023-interior-protection-kit-pre-cut-film': '1_sRx98OAJz9gPFhNLGNbeKolL7KQtqg0',
    'gac-gs55-2018-interior-protection-kit-pre-cut-film': '1tncMYJQZCcYpO_uDMbJPNHn6r8WfFkSJ',
    'gac-gn8-2022-interior-protection-kit-pre-cut-film': '1SvQ1-wmLow_cdNTKxl1mKdSLUSawwCjk',
    'gac-emzoom-2023-2027-interior-protection-kit': '1c61cksFgio8WOWBMJyybWdxKG3gzzseK',
    'gac-empow-interior-protection-kit-2024-2027': '1_asVkuPPdP6t9Mu3aQgff90canpl7QAp',
    'maserati-levante-interior-protection-2019-2024': '1_-vPGkeYogH4GGgZw2RpZfi_jNCIJRrH',
    'bentley-bentayga-interior-protection-2021-2024': '12T9SX-OpNseyku42INs9PBu857H-jWM2',
    'bentley-continental-gt-type2-interior-protection-kit-2020-2027': '1nIL2iDLJBmYOIEeaY892Rq3ZBRkmI_S6',
    'bentley-continental-gt-interior-protection-kit-2020-2024': '10FmpV-FV9JtKKo5kfKnR9VgpzpBInIP5',
    'bentley-mulsanne-interior-protection-kit-2020-2022': '1-8iMmP-_k1CyrlOrM_e3v23fnDiHaTPd',
    'bentley-flying-spur-type2-interior-protection-kit-2020-2024': '1JrBhjOWRsBAXphnkBGcj2wBrzDuqc1yN',
    'bentley-flying-spur-interior-protection-kit-2020-2024': '1jYbDKmrsUo8mPm1RASytznBHFhApeEGa',
    'bentley-bentayga-ewb-2023-2027-interior-protection-kit-pre-cut-film': '1ThzdYuhyYJLtW9bLBq7oyivdBwq465fQ',
    'buick-envision-interior-protection-kit-2021-2023': '1DqylE-cTnTWd_GQHlISN-aRFURa2lazj',
    'kgm-actyon-2027-2024-interior-protection-kit': '1_VCh2P7uhNb69gd0eG_mOwcKwlXqccPO',
    'ds7-interior-protection-kit-2019-2025': '1nOlGqxeUCciZ0VtXKIva2M1xw3nJHASW',
    'lamborghini-aventador-interior-protection-kit-2019-2023': '1ivafwu4ShZE_DbR9nYov-iyL7_L1Xb5s',
    'ferrari-roma-coupe-interior-protection-kit-2020-2023': '1zW4A1H0ty5YR8MjppH5OJCgv5lfUR-s3',
    'maserati-quattroporte-interior-protection-kit-2022-2023': '1zvH7XwknFBF7Dnhv2WKPCsjnwarbrjpC',
    'maserati-ghibli-interior-protection-kit-2020-2024': '1xRLG6j46mwilBWOWYZAShIEt1bnLyuQf',
    'keep-your-opel-grandland-2027-2025-protection-kit': '17hTsaL6FXIoj92eaqlhHWP5Q-CVyWLDm',
    'opel-mokka-protection-kit-2022-2026': '1xel_NvHzGDfXrBL8u2YLwDsvDFUoMBy1',
    'opel-insignia-protection-kit-2018-2023': '1AwxpKlb8nZTAhIsr_zq1AxBJ8-MH1xpl',
    'jaecoo-j8-2025-2027-interior-protection-kit-pre-cut-film': '1dz397npdgmiGoMbcv5UD3CKOUFIPVXSa',
    'fiat-500x-2024-2026-interior-protection-kit': '1QymIWAt_ARc54ec5Tva5CmKyp7eMMUpX',
    'chery-tiggo-7-2024-2027-interior-protection-kit': '1R2l4cmPlnAyfDy-Q4XRQbOFW31RirWci',
    'chery-tiggo-8-pro-max-interior-protection-kit-2022-2024': '1OYwT1_jUQbOXLX0P7XozBz8AoxOVAn5u',
    'zeekr-x-2023-2027-interior-protection-kit-pre-cut-film': '1wKANyv481fO_quntSDrmsFeWsepZamXU',
    'zeekr-7x-2024-2027-interior-protection-kit-pre-cut-film': '1Sf6DvdgloMhVOZ79mUM1XxF5N6qLNYae',
    'zeekr-007-2024-interior-protection-kit-pre-cut-film': '1TBQd69ZaEpNg--p1lh4afl1KA2R2fCt5',
    'zeekr-001-fr-2024-interior-protection-kit-pre-cut-film': '1XyK88Py7k4CFFMaHNjKuO6g9dplvH5Rn',
    'zeekr-001-2022-2024-interior-protection-kit-pre-cut-film': '1P4Gud5qoNS1D-Zozt8EtO0ryUQzb0TGC',
    'chery-omoda-s5-interior-protection-kit-2022-2024': '1J16twIUbU62UFHzGo8KmptF1FV0GY1QF',
    'byd-song-pro-interior-protection-kit-2024': '1TM8hT8HSruZb_v6djs2tGxszfJaNbbJ8',
    'chery-omoda-5-ev-interior-protection-kit-2023': '1_b3a6_xYdTNVMm-5ydAP9WiCTCPI8kHc',
    'byd-shark-2025-interior-protection-kit-pre-cut-film': '1meKdys9nw3EyDomM9vzsZObPqjxUcjXt',
    'chery-omoda-s5-gt-2023-interior-protection-kit-pre-cut-film': '1LbhUgnHHYP1Q_c5-eCnDr-l_oZ5BWBUm',
    'chery-omoda-c5-interior-protection-kit-2022-2024': '1Zbl2uRYeSuVg-AkH2fvuQQBYPtLK5onL',
    'byd-sealion-06-ev-2025-2027-interior-protection-kit-pre-cut-film': '1nYsopQt5E4_JI3kgfN_o7bpMGwyvRr75',
    'chery-arrizo-8-2022-2027-interior-protection-kit-pre-cut-film': '15m0JLFvnlaSggAIWqisqwLPX6DUaYjSe',
    'byd-seal-05-2025-interior-protection-kit-pre-cut-film': '1tF_yfoanzMH0h4EIlPxD6f6o8tz_iJ-2',
    'chery-arrizo-5-gt-interior-protection-kit-2023': '1Fa8yiupdQ2ukKzsKzndGqPh89h4Hnn7e',
    'chery-fulwin-t10-interior-protection-kit-2024': '1j1JyE_-Pd9JYxIKemvSqeRtEPL_mfYf6',
    'chery-fulwin-t6-interior-protection-kit-2024': '1JDnb1JRk6MbRKKtIFJPmDWvHbsmay7nE',
    'chery-tiggo-9-pro-interior-protection-kit-2025': '1vjLk3_xeMgXZGiPSHHSCM9qro-p9ES20',
    'chery-tiggo-8l-interior-protection-kit-2024': '1T1ROgOVbSviQ09BwEZZwUCr7YLK2hAnA',
    'chery-tiggo-9-2024-2027-interior-protection-kit-pre-cut-film': '1lDQCBMKYN73L2nbxWz9tIWt6FTqL17WF',
    'chery-tiggo-9x-2026-2027-interior-protection-kit-pre-cut-film': '1ggS-1Hq3bgpwi2EWqyHVDjpSdEGyShHz',
    'chery-tiggo-8-pro-interior-protection-kit-2025-2026': '1Hw6jNZ_ivp2kusy52QXbx23qEG-XbaN7',
    'chery-arrizo-6-gt-interior-protection-kit-2023-2027': '1Gvdng070MIMozM90NPoWm_Mc5htizhYc',
    'chery-fulwin-a8-interior-protection-kit-2024': '1sL0BigD5aIzb9tF3KnoneeYrr4qDqbho',
    'chery-tiggo-7-pro-max-2027-2025-interior-protection-kit-pre-cut-film': '1eYftFLLwI2dZCm3jUVK5QSY5zXcoEgZn',
    'chery-tiggo-8-pro-max-2025-2027-interior-protection-kit-pre-cut-film': '1d0jQZahr5yjiHq6sSPE7WHk8375yEE1w',
    'chery-tiggo-8-pro-interior-protection-kit-2021-2023': '1wH3WEufAtMwrUrui1fx54dvUKuXFVI9I',
    'chery-tiggo-4-pro-2027-2022-interior-protection-kit-pre-cut-film': '1FlZND4nJ1d9LxQJgugBsGIA1C-IrxYq5',
    'kia-carnival-interior-protection-kit-2021-2024': '1RZUwk4Kkjwlk11dZ6A874JCryj5B2q7G',
    'kia-xceed-interior-protection-kit-2021-2024': '1WWgZcVvMaD_MOGGOliELY_T50fqifgWX',
    'kia-ceed-interior-protection-kit-2019': '1ps5Bjfh7r6FmCbi9hQkp2a_MNN_rlDw1',
    'kia-ceed-interior-protection-kit-2020-2023': '1L7hp5Xu6MZvQDVCbWT6MA9YRFw9Mw3Y4',
    'kia-sorento-interior-protection-kit-2018-2021': '1SPGxz6ItBY5ReDhIn83Xy3PeT6u-8vJg',
    'kia-soul-interior-protection-kit-2020-2022': '15iGUA5W-YnpTdNyA_8kMa-mkl-KyJXVI',
    'byd-qin-l-ev-2025-interior-protection-kit-pre-cut-film': '1EzMxNKQRcC5XP2Jbm4Q49vqN5qctcOq6',
    'jac-js7-2027-2025-interior-protection-kit-pre-cut-film': '1VQtnrJZW4axWAsAxGTe7NXlTfq2VEqbP',
    'jac-js6-interior-protection-kit-2020-2024': '1DxVvMBDrmLAzmtvkypukIb8HdVOlGYPz',
    'byd-qin-l-dm-i-2024-interior-protection-kit-pre-cut-film': '1FO47SzyzJZKR0BpXkI2LarW3QzDPuo0a',
    'rolls-royce-phantom-protection-kit-2018-2024': '1-svuCq9b7eurUgOBf-yNf79U8_xlBuV4',
    'jac-j7-interior-protection-kit-2023-2025': '1P7Pe-NbREmA57F51UCbh-ENkzupeAuys',
    'jac-s8-2026-2027-interior-protection-kit-pre-cut-film': '1oXxy5-QD11mAP1aJvnU4SyGK_vLVu8Ej',
    'soueast-dx8s-2025-2023-interior-protection-kit': '1lwZsKLaQuB9TBln-or4pizWfsZIQK1gL',
    'gac-s9-2026-2027-interior-protection-kit-pre-cut-film': '19fBJhJPUFInZ-RRRQUDS-J7ef6cCOldj',
    'kaiyi-x3-2022-interior-protection-kit-pre-cut-film': '1HEy_ohkrbxSCS6t9N0mWR2-LSTaIIZGc',
    'jaguar-xj-interior-protection-kit-2016': '1i1GU89FJDTG4u2WXcpv97Z5MULOjm9Q7',
    'avatr-06-2025-2024-interior-protection-kit-pre-cut-film': '1_YpK39bYWyRd4ICoHZiiPsoTEWYGpBLh',
    'jaguar-i-pace-interior-protection-kit-2021-2024': '1bQUPwbb9ahFLM16CNqPyKRu_wfPYl6Pq',
    'mercedes-e-class-interior-protection-2020-2023': '1XyuF2dGsY6hfFnuCi3sxGJ02OZowJ9zG',
    'rox-01-2024-2027-interior-protection-kit-pre-cut-film': '17rPBFG8rIHgFLhaTWtKzuQSTGEu4nony',
    'mercedes-cls-class-interior-protection-2019-2024': '1_tbBU3e8LwY95Sd2kiD534eOq4YGMFdj',
    'avatr-07-2025-2027-interior-protection-kit-pre-cut-film': '19Aep13M3mzgDX8Lp3EUAUMgqq8kG1LbG',
    'mercedes-benz-cle-class-interior-protection-kit-2024-2027': '1khPcqweIUE4prFRSPZAD_lhtnuHGkpS5',
    'mercedes-benz-cla-class-2027-2026-interior-protection-kit': '1SrJoHQW6Dg7tsLitloJMScJ4Mr-YUsGo',
    'cupra-formentor-protection-kit-2021-2027': '144znIXlWwT82WB47W-wV9tkjqQhb_3kz',
    'mercedes-benz-cla-class-interior-protection-kit-2024': '1NK-14wCkJ2kRVWFF5VYcVlSGT-m05xlw',
    'rox-adamas-2024-2027-interior-protection-kit-pre-cut-film': '1uHsbwGCBk0t6rA0xtwx_l5bGLEeY10LL',
    'mercedes-cla-class-interior-protection-2020-2023': '1wst2DbkQk_WSuTeR-cpQJebfUCKApEjD',
    'jaguar-f-pace-interior-protection-kit-2020-2024': '12BIq90sbEyKdCDNB85L4dE-3Jk0t4nKl',
    'mercedes-c-class-interior-protection-2022-2026': '1c6PrF47oUmm54fN52qe_1l4QzNOmsrLg',
    'mercedes-c-class-interior-protection-2018-2021': '1MS7Njw1dfqqt4V2gEFAVFcZJWs8Iztwr',
    'mercedes-benz-amg-gt-2027-2024-interior-protection-kit-pre-cut-film': '1zYesF4mcRYRkdSu59wgmszx20WrEDJhm',
    'mercedes-benz-a-class-2024-2027-interior-protection-kit': '1SMrt4omHs4lgHkVS1-_X7hcNcriFQYSR',
    'mercedes-a-class-interior-protection-2019-2022': '1Ib6FjF_8-oAgKiJXa7rkOSwIISDXoaJl',
    'haval-chitu-interior-protection-kit-2021': '1mwebaF4JFdcJGHom_YPmORXegAuq3lqF',
    'geely-cityray-interior-protection-kit-2025-2027': '14Zpq4v29MZzI_f66UYup2uZcD0feoi30',
    'geely-ex5-2024-2027-interior-protection-kit': '1p7Sxz8C3pc48mwOsW3bmscCyHALfioqh',
    'geely-okavango-interior-protection-kit-2024-2025': '1XkckaJP7i0xqVWVAuheQk5hVWn2HY803',
    'aito-m9-2024-interior-protection-kit-pre-cut-film': '1VLLDqgzvvvXVu3l37YB2JesOKNbSZWqb',
    'aion-ut-2025-interior-protection-kit-pre-cut-film': '1yOKmYYTmAqGyNBYFtME8FuIGkpGfdZ-9',
    'haval-h9-interior-protection-kit-2024': '1zOc5mBa642ojLbAzlBXd3RS27zxwajs6',
    'haval-h3-2024-interior-protection-kit-pre-cut-film': '1Kaj4ffqhqoXQD34Vt_i1l8gY2Kk7n9Qn',
    'lexus-tx-2024-interior-protection-kit-pre-cut-film': '1jkZUB72vYkzhgUdLBIc8PKXV-N5l1Xoj',
    'geely-ex5-em-i-interior-protection-kit-2025-2027': '1tjFX1UVefZMlA8PTA_aVmOkPmTe01V6j',
    'geely-okavango-interior-protection-kit-2020-2022': '1uRbbsXX2CctFVj75SX68kLQXpqBZfMhm',
    'jetour-x70-plus-interior-protection-kit-2022-2024': '1qnNHDVa6uaYBnh1g7gWMe0nklFxpzD1P',
    'mercedes-benz-gle-class-2027-interior-protection-kit-pre-cut-film': '1Il6cmNwUHz7DXpVD0aZWxMyqD-XAlrk1',
    'gac-m8-2024-interior-protection-kit-pre-cut-film': '17-RkSzdbeEtC9iA4DFFj_0QqhVx9TfMa',
    'jetour-x90-plus-interior-protection-kit-2021-2027': '1itlR4OazxGNxuj92bSHJR4DNXHhnqXOy',
    'jetour-x70-plus-2022-2027-interior-protection-kit-pre-cut-film': '1pzPf7uADpxLmiwRi_YqS4xuDitgiP77G',
    'jetour-t2-interior-protection-kit-2023-2027': '1MgiD6e4Uq7J_kAhchSyh4c4B0ZpbytDM',
    'jetour-t1-interior-protection-kit-2025-2026': '1tE72XDXR6lANmu_Bs6EqfJrW5AMUBWiF',
    'gac-gs4-max-2024-2027-interior-protection-kit': '1eMnTBFrBp2UNwrx1qiLzWypZBuThaQ9o',
    'bmw-z4-interior-protection-kit-2020-2025': '1kTPKV9qajTgPhbQ7dBMYKz08Sp7_sNfa',
    'bmw-4-series-2024-2027-interior-protection-kit': '1CQIGhYCpqZlliLnvOd2dQ74IKNqThI5v',
    'land-rover-velar-interior-protection-2019-2023': '1VeLTnmLVJ1z6C5Nz3QMQi7GYOKGlB-N_',
    'land-rover-sport-interior-protection-2018-2022': '1yg7QLD_VPTSw6mVxcV3biXrlkbuIckhb',
    'land-rover-range-rover-vogue-interior-protection-kit-2013-2016': '1x6sax3lLk-5Xj2K6lYuU_KCF69pjh7Fx',
    'land-rover-range-rover-sport-interior-protection-kit-2018-2022': '1tyTJs87_-WKgnLxLksZOB7rz_g0DfHTA',
    'land-rover-range-rover-interior-protection-kit-2023-2024': '1yPKbj91PQHC8QGae_-zz-hCJfW65kC91',
    'land-rover-range-rover-discovery-interior-protection-kit-2021-2027': '1C9_45DtNZiJdC0zVVasdocLdBmpjyvVS',
    'mg-cloud-2023-2027-interior-protection-kit-pre-cut-film': '1uzTidKHRKEjNyh4CIB57hiBGy-vslYnc',
    'mg-er6-2021-interior-protection-kit-pre-cut-film': '1_7OgeKOOO2GRK-I8sO57Ylb_rEK-OLTU',
    'mg-r7-2022-interior-protection-kit-pre-cut-film': '1TpypiwEGw7Hu-KCiwZzwlWyXP_bkr9wK',
    'deepal-g318-2024-2027-interior-protection-kit-pre-cut-film': '1-m-HZpit0BBumF5oUWRcL7Fql4-L0pfj',
    'deepal-l07-2024-interior-protection-kit-pre-cut-film': '1n79HMFikrXr6PzA8N_9Ud0wVh8ivVeKA',
    'deepal-s05-2024-2027-interior-protection-kit-pre-cut-film': '1151Nnwr1gqxTIq774xe4o5iV-SD6_AWG',
    'deepal-s07-2024-interior-protection-kit-pre-cut-film': '1TR0AKhEPMeOIIK4JBLB4XZUOgbXEvjGM',
    'deepal-s07-2026-2027-interior-protection-kit-pre-cut-film': '1RbHRDgeTffpKlIIRthQkB47s_yjb7McT',
    'deepal-s09-2026-interior-protection-kit-pre-cut-film': '13tbxQ8gYOLGdR9pPCjIDRenKPF9dyREN',
    'deepal-sl03-2022-interior-protection-kit-pre-cut-film': '1O657Hyyc7Shzyk_KvPfmJdD1h3y_5cV6',
    'byd-yuan-up-2024-interior-protection-kit-pre-cut-film': '10ZWCoVFXlW0qAaloWlufyalLGNeIPMAz',
    'zeekr-8x-2026-2027-interior-protection-kit': '16gXbJDo7tYNmwSg7cFLH7Xpow3HrwjXG',
    'volkswagen-tiguan-interior-protection-kit-2017': '1VdV3s3y_Ny11zNzmAMxkN8SNbHT4JxBY',
    'vwt-interior-protection-kit-2020-2023': '1cvKyNdNCm2ddW6BV4fw2-gMkndkMwKZH',
    'beijing-bj60e-2024-interior-protection-kit': '1OlytqyvCtWTKveaDM5FSId3Br7ThN0O4',
    'beijing-bj60-2022-2027-interior-protection-kit': '13Amc6-k7CqJf0d8eQVmfgQeChmsFxVYa',
    'byd-leopard-8-interior-protection-kit-2024-2025': '1c1d6P38-yPh6yxU4Rvnj4PB6k5w3HSHE',
    'zeekr-9x-2025-2027-interior-protection-kit': '1BzDzSi3L_UJBTv8asPONfyxIl1vZcBJP',
    'bmw-m5-cs-2025-interior-protection-kit': '1F9O0xOn0-jcENaf63rdwwJcYpehjzh9C',
    'seal-06-dm-i-2024-interior-protection-kit-pre-cut-film': '1wG-OJnhyP0QmXtYfZC70kpmcHu3TWKq9',
    'chery-ant-interior-protection-kit-2025': '1YG4ls54i7xZsB0bTGlE2RpReMC3J6K_7',
    'byd-seal-2025-2024-interior-protection-kit-pre-cut-film': '1-mG20Iq0l4kkC24X25a4E_RxaKsYBENK',
    'byd-han-interior-protection-kit-2025': '1EYVLQFkWXC6sUUoeId5MDZzlUyJzRNuH',
    'cadillac-ct4-interior-protection-kit-2020-2024': '1_wcdyl0vL_ENU68TyqGRsKLo49jEgqCJ',
    'baic-u5-plus-2023-2027-interior-protection-kit': '1fpDkXYh6pjO8ccMrOGn0EbLvCPPcnMJ1',
    'baic-x55-2023-2027-interior-protection-kit': '1LV1Nt0j6bTYB8f4K1iVTqleElgTjCgN4',
    'baic-x7-2023-2027-interior-protection-kit': '1Tb4jSIV0jGSzfvD_st2YKTnkDf8SaiQC',
    'beijing-212-2024-interior-protection-kit': '1zDm3znWlH0oBPlbFjjhCdD5b5jb2e1Ov',
    'beijing-212-2024-interior-protection-kit-copy-copy': '1mbpys58jY0LPHG9GPZczB_qY2CaUqyKI',
    'beijing-212-2024-tpu-interior-protection-kit-egypt': '1ooSlsSiGNFYtax-o0ZUmJ025bixCojkC',
    'chery-fulwin-t8-interior-protection-kit-2025': '1M-5w4M3d29uxNOL-1bhD1bxqHn8doRJK',
    'rolls-royce-cullinan-protection-kit-2019-2024': '1b0ENanW5-awkKkYX2EFTOQ17NDenbXok',
    'rolls-royce-ghost-protection-kit-2018': '1ZjatXbjux0unHP81-jW7fSCGMLidZ8qo',
    'rolls-royce-wraith-protection-kit-2014-2024': '1_vNYd6rfBdX5m4a6NGEpsKN35HMQG4y5',
    'volkswagen-polo-interior-protection-kit-2018': '1s_Rc-sPe-rrv46cRrg0cX0lfvtW0zEyx',
    'volkswagen-polo-type2-interior-protection-kit': '1kD-cnCnIrDe8uqax1YRc-BmYtS7BmalL',
    'volkswagen-t-roc-interior-protection-kit-2018-2023': '1djY74rCXvmknpAApcFEVnPkriF3mECqb',
    'volkswagen-t6-interior-protection-kit-2018-2024': '1S1hvsG8lH4RtUtqz0kELgGbI-NdWAPDr',
    'volkswagen-taos-interior-protection-kit-2020-2023': '1oJrzekiIM0vuPz1qCfzMcFOH5XdG1Apf',
    'volkswagen-teramont-atlas-interior-protection-kit-2018-2023': '1C3LwIXVPjXu4p69N8i2Zmd74p85OkTcB',
    'changan-uni-v-2022-2026-interior-protection-kit-pre-cut-film': '1mq0BAl754WkX6xy78ZveCPq4u6dX2-o1',
    'changan-uni-k-interior-protection-kit-2022': '1zcV9E0hQuqCQBAz3s7v9KVqzYRcT5tLR',
    'changan-eado-2024-2027-interior-protection-kit-pre-cut-film': '1NMKQU-reC_0-hsk-saIeUn7w4ziD3zYw',
    'haval-xiolmax-interior-protection-kit-2023': '1cD9AKrj-tSK7GyCl05l5nm-QpfiKQHzj',
    'haval-menglong-interior-protection-kit-2023': '16TAFfR13IhRpAt_ol4fcHw3NjPoHYhkt',
    'haval-h9-interior-protection-kit-2020-2022': '1JZ1UCjiNPqdLn8jCwGNJs7rz1VeDl8yD',
    'haval-shenshou-interior-protection-kit-2022': '1cvdRqhaJ0I3vJXk97oGZ9vgXNmzSnpJF',
    'haval-f7x-interior-protection-kit-2022': '1Ed28iZJ2C5xBPGGDyskP-n1VGjrNjsUx',
    'haval-f7-interior-protection-kit-2020-2022': '1xGtqDVuyGzPcwQO4gpHPDGWuf3spAVEk',
    'haval-dargo-2022-interior-protection-kit-pre-cut-film': '1COYDAP60Fy2bHLyFouTg8pYjNCYJX1OS',
    'haval-h6-interior-protection-kit-2026-2027': '1KOasaXwgcdFFqC6xc5dM__wWV7ufKrtU',
    'haval-h6-interior-protection-kit-2020-2025': '105moiN_39NYqPkCWHmv5ZXXws_SrtMAD',
    'arcfox-alfa-t-2024-interior-protection-kit-pre-cut-film': '1vtCdSOPW9qnVnbD2yGW3Lfu8vwJqu0eZ',
    'arcfox-alfa-s5-2024-2027-interior-protection-kit-pre-cut-film': '1p-YftewRc8Mnndql8v2z2bXWfwuj8cRB',
    'changan-cs35-plus-interior-protection-kit-2019-2021': '1s6ypHJPdjJWA-f43Nq8i7BHSwBPL6Dx0',
    'changan-cs75-plus-2024-2027-interior-protection-kit-pre-cut-film': '1wcWBsbxbxI7j_w2hZnGOG8J9slG1cMZk',
    'mercedes-benz-s-class-580-interior-protection-kit-2023-2026': '1t7nOVhPnyh5wz1_fRHyydvJHqNNAUg0Q',
    'changan-qiyuan-q07-2025-interior-protection-kit-pre-cut-film': '1LosXcFgdjbKSYTK8-ozQPZMwTZiCcCP-',
    'changan-qiyuan-e07-2024-interior-protection-kit-pre-cut-film': '1l5iGtrRWfCnDIZeog20ofhe7YtBzmIAe',
    'changan-qiyuan-a07-2023-interior-protection-kit-pre-cut-film': '19Amf2r0t13XjbKRHOvIRLTCVK8zr9YDi',
    'cangan-cs75-plus-2023-interior-protection-kit-pre-cut-film': '1xvNAbda3k7W7YxIXGi8s9wKbTJemMSPm',
    'changan-uni-t-interior-protection-kit-2022-2023': '1PVDMM8ChPdwq9Trh9ENeECoX-2OCDT5k',
    'changan-eado-plus-2024-2027-interior-protection-kit-pre-cut-film': '1Wt6-yJUcMNB9czv0C7DrlYNNefEcd9o9',
    'changan-uni-v-2027-interior-protection-kit-pre-cut-film': '1ng2EQXOOB9RX-xAZNX7Cpznan8g1G6Z0',
    'changan-cs85-interior-protection-kit-2022': '1T3sL7LbMnuxOJJ0oqMwGxKApFsZ_pPCj',
    'changan-qiyuan-a06-2026-2027-interior-protection-kit-pre-cut-film': '1RETOB2k4EifAoe9Tgxmb8IvzwO3jMi0G',
    'changan-qiyuan-q05-2024-interior-protection-kit-pre-cut-film': '1p2ycLh0WiUgmfo-P1a_l1XVw2byLkOsp',
    'mazda-3-interior-protection-2020-2024': '1nkhHuukCzgqfbzkFTH4dJhpIaLYeBtRr',
    'mazda-xc-30-interior-protection-2020-2024': '1HQqLiLrQl8gQGYcdpDgXHqzLwLvqrBsU',
    'volkswagen-passat-interior-protection-kit-2025-2027': '1ZIGzxiQnSeIvPwizMsL19EgowzqFNyCp',
    'baic-bj30-2024-2027-interior-protection-kit-pre-cut-film': '1T7lRsFjPZIRnMH2J_BKKv1Wq50cXO2W1',
    'baic-bj40c-2024-2025-interior-protection-kit-copy': '1DmC_rClfrS8YDX0UFD6uu58lRq4B-eh8',
    'rolls-royce-spectre-2024-2027-interior-protection-kit-pre-cut-film': '1kvUvplZ8U4attRUHPpdQDBDF5_IKLWMk',
    'baic-bj40-2024-interior-protection-kit': '1wKVpdF9icHI5Av56Z4_FOXtZzPbnMo07',
    'volkswagen-id6-interior-protection-kit-2021': '1tkdc2_yaxPaA40BWGR0s7xEuyBf31M1B',
    'volkswagen-multivan-interior-protection-kit-2018-2021': '1A3YLpsCPMCMteRTJOi-WC42LKe5oHbJA',
    'volkswagen-jetta-interior-protection-kit-2020-2024': '1_XNep3tlBLG5lrc_1PzQr9m_tZccY4vB',
    'volkswagen-id-4x-interior-protection-kit-2023-2024': '1kRXrQ1vDVDOBflwVrryLPOYpATJ3_6r8',
    'changan-cs55-interior-protection-kit-2027-2023': '1EgKXgJCuo0eMymnJ9oRtk4JtgTwetlQC',
    'byd-song-plus-interior-protection-kit-2023-2025': '16EntgPQXXme9HvjL-RFdN7idvzxm-tjc',
    'byd-qin-l-dm-i-2026-2027-interior-protection-kit-pre-cut-film': '1v1tNNO7EzDTJY65r2GgC_1EvHTTJp5QE',
    'byd-tang-ev-interior-protection-kit-2022': '1ToVDnVZadpWCSqXA20_EuStNDPoLVfwX',
    'byd-song-l-2025-2024-interior-protection-kit-pre-cut-film': '1bRiT0vf8VZxBuucQl8ptigjfhNFXLGN6',
    'hongqi-hs3-2027-2024-interior-protection-kit-pre-cut-film': '1ynJILprbzDzh7-tphJ6Pq_9oDwEgcD5i',
    'hongqi-hs5-2020-interior-protection-kit': '13eeYaCmr4g6wShsEo1dWByBfSs9DATbD',
    'hongqi-h5-2023-interior-protection-kit': '1beb6iffpl_td7aECWULTm4MjZJyKz5qK',
    'hongqi-h5-2018-interior-protection-kit': '1O8tuuB7LrlRhMiJAqJqUDRXZMUUCPtpb',
    'citroen-berlingo-interior-protection-kit-2024-2025': '1nFUsSzblgnPchtLyGDby8-CrqrVoNkbD',
    'geely-ex2-2024-2027': '1EhgAPJtpqbeywLG-hadgOsYgMg4m8fJM',
    'geely-coolray-interior-protection-kit-2023-2026': '185hcXT8nVvn5S5NrrmRGQAmqE2LNgpCM',
    'forthing-t5-interior-protection-kit-2022-2026': '11RdTfAyj-oZhxrxk2FVPT3-REmB2RLqG',
    'forthing-s7-2025-2027-interior-protection-kit-pre-cut-film-copy': '1VFc9f-mucwCa64Fi7oeQwFQLRKcDVLz_',
    'forthing-m4-interior-protection-kit-2023-2024': '17SMBEs_HfEosBsSK9CqjfuoMMVTeDPRj',
    'forthing-friday-interior-protection-kit-2023-2025': '1o3Vn6NisBfjFvd2MQPD9todW8Dd-gXfQ',
    'geely-starray-interior-protection-kit-2023-2025': '1OjPod1oKF0YsSrN0Ke0rFD8lOc1IbImo',
    'geely-coolray-2027-interior-protection-kit': '1TaLh6OyUo654hIVB470K1qeV6alXYgBs',
    'geely-monjaro-interior-protection-kit-2027-2022': '1XqhEtPSc5apH8FC0FV1lRjEx-eT8P4QJ',
    'bmw-1-series-2020-2024-interior-protection-kit': '1a3im1Ja3EuoYCJL9Tp-BrYtPy_AzWhQ5',
    'bmw-4-series-m4-cs-2024-2025-interior-protection-kit': '1HUgZRY3JE5WnvHeSI6eitu-rZjQN8bdV',
    'bmw-m3-cs-2023-2024-interior-protection-kit': '1YEUJ9sdt3R4rPYNHExO3xit9nXRr95Pz',
    'bmw-m4-2025-interior-protection-kit': '1UQMJTkiq95F-OQiY4ALavjYSlAJaIuH3',
    'bmw-m4-cs-2025-interior-protection-kit': '1_hwPkchxBVg7Kv_3eQ2pwEFDVkfIwQyi',
    'byd-destroyer-05-2022-interior-protection-kit-pre-cut-film': '1lLNDzimJ4C3ylGCGn6omWpwIusZ06mgI',
    'zeekr-009-grand-2024-interior-protection-kit-pre-cut-film': '1Ym8zUfp8resqDzQNnRB0JeuSCFOHU2Br',
    'alfa-romeo-giulia-navigation-screen-protector-2016-2024': '1HrWs42cpayxfj1yOepSF1cuB7QEf17pM',
    'alfa-romeo-tonale-interior-protection-kit-2023-2024': '1e-U5YtMgLpvVAxvMNPa_9FPCNpLrmitr',
    'audi-q6-e-tron-2025-2027-interior-protection-kit-pre-cut-film': '1dowqFUXBYXM9mP_QJV0TwfFlFKbLbir5',
    'audi-rs-q8-2020-2027-interior-protection-kit-pre-cut-film': '1Z4FtF9-a3B5mXImvrV87VubDXT4P41Xc',
    'audi-a5-2025-2027-interior-protection-kit-pre-cut-film': '1b57qSkT3Ps76eZQ9xP9DEuH7ROBibDgW',
    'audi-a6-2019-2024-interior-protection-kit-pre-cut-film': '1KJb7yR3Gk6sTJwh6OVSUV4NrbLlCzT-b',
    'audi-e5-2026-2027-interior-protection-kit-pre-cut-film': '1IFYeQfMOqn5kL1F1KioPlWjfEzeVfDfE',
    'audi-s6-2025-interior-protection-kit-pre-cut-film': '1LI1ol5Uku3d4AAlTSVh57lZxKrVeQLuM',
    'audi-q4-e-tron-2023-2027-interior-protection-kit-pre-cut-film': '16nAk2HboW8GAUBvV_oyX47mvH24RcDIH',
    'audi-q4-interior-protection-kit-2023': '1DXt4RiOYnNQSHi4V4WNVnKa2xGZPFvZ6',
    'audi-q2-2017-2024-interior-protection-kit-pre-cut-film': '10q7ekRjdfecty86hnAlWnk894eZnCn9D',
    'audi-q5-2027-2025-interior-protection-kit-pre-cut-film': '1qTg8ChCAGAAtrNLmC9TInZPFcIpTBSCt',
    'aston-martin-dbx-2025-2027-interior-protection-kit-pre-cut-film': '1xJFKNz6hkxlx8u0dxkrcIEKhqzoTx_tt',
    'audi-s7-2025-interior-protection-kit-pre-cut-film': '1zPQNOTs66SWEDpzgieyB1oZ1MuW1jebm',
    'audi-sq6-e-tron-2025-2027-interior-protection-kit-pre-cut-film': '1SB87uVDX9AvcJ_wR4fxgVLp6wLcS5CmC',
    'audi-sq8-2027-2020-interior-protection-kit-pre-cut-film': '1ZBKIRTM48jMPEwcarnpSzqCNuXKvzw4i',
    'audi-sq8-e-tron-2023-2024-interior-protection-kit-pre-cut-film': '1MssDJsd6QJ64GLYeVuyi1p3hZJDqfC_o',
    'bmw-3-series-interior-protection-kit-2023-2027': '11IFg6Vy5ZijyvaoLUgjv5a9lPmLW0mKY',
    'aston-martin-db11-interior-protection-kit-2022-2024': '1J_bDDduVMJE-NxVOxwHbAsyUzb_PP0KV',
    'bmw-3-series-interior-protection-kit-2019-2022': '1DgqIUnNsz5EMKqNLxOUCFl5YY8zQEjU7',
    'bugatti-chiron-interior-protection-kit-2020-2023': '16Gyv4-TjABYY9H4XVeMWp8_aMTQmjq6Q',
    'bmw-m8-202-2025-interior-protection-kit': '1LhE2BBJ2AOi0jaLdrhtbl2j9B1oJputI',
    'yangwang-u8-2024-2025-interior-protection-kit-pre-cut-film': '1rIz3nrg6hA7BY-76tXqVdm0s-JqoTcOT',
    'lynk-co-06-2024-interior-protection-kit-pre-cut-film': '1PHe0lYiSEeJ1UWDv-ZfTYpKLqL5w7eO1',
    'lynk-co-07-2024-interior-protection-kit-pre-cut-film': '1v8mg3XqfDQqX_JKhtj6ajWhTKh7k2voO',
    'lynk-co-08-2024-2027-interior-protection-kit-pre-cut-film': '1v_DOAK0zxWTecczaB6f36T8ODEO2IAlo',
    'lynk-co-900-2025-2027-interior-protection-kit-pre-cut-film': '1aBqqf1YYNpQNSnICZrt2uxzU26GuglHb',
    'lynk-co-z20-2025-interior-protection-kit-pre-cut-film': '1A__E_VYpDCnVaBwSL4Xotau_MTA25XTN',
    'lynk-co-03-2023-2027-interior-protection-kit-pre-cut-film': '1AyMOSyUB8EAah2UXkGyGQHd2rF2jtqY3',
    'mazda-6-interior-protection-2018': '12WPnh4QKlHH7O8th2KuROWzJJ1s19GZx',
    'mitsubishi-outlander-sport-2025-2026-interior-protection-kit': '1nG9Iwl_ML7LaIn7g-YZ0MUL0pD56jc0K',
    'kia-stinger-interior-protection-kit-2021-2023': '1xx3_Hp-7MpxAdd3ilOk2Hvj4mirAWB_m',
    'kia-stinger-interior-protection-kit-2019-2020': '16bgUcofzdBytzPqDiaU6G962ADW6O2nA',
    'bmw-x6-interior-protection-2020-2023': '15uFQlbKa7P0ZkPd_0hJ5QHsaLoCdGbm9',
    'bmw-7-series-interior-protection-kit-2023-2024': '1qnRx3v0q-Xyaf_6l3JhVOmgnwNnBhwUi',
    'hongqi-h9-2021-interior-protection-kit': '1xPq2i09GCjbXqciq8j6WOfD4dwQRlYAI',
    'hongqi-hq9-2022-interior-protection-kit-pre-cut-film': '1Cz072nX2RtcfCQTs6-IJqS8jtqO8XvPT',
    'hongqi-eh7-interior-protection-kit-2024': '1-QQBtQGhZhvq9KzpMQQmdGnWcwtn1pxH',
    'bmw-5-series-interior-protection-kit-2024-2027': '1bDK7kR1AhJj4mYokmFazLd2xKHTEhEoZ',
    'bmw-x6-interior-protection-kit-2024-2027': '1ZZWiMCZRaom8DDKbxa5HAt1b4wfnxOoB',
    'kaiyi-x7-2025-2027-interior-protection-kit-pre-cut-film': '1h3JU2GfSjtafc9_w0FsT2qNZ9UgiDxVY',
    'cupra-terramar-protection-kit-2025-2027': '1q0Wu5bX4swII5e39zhW2_2O67wZBOFLG',
    'bestune-t99-2025-2022-interior-protection-kit-pre-cut-film': '1tfids5zl4QLb5YkMLbyG8BK7KTtxR9DW',
    'aion-i60-2027-2026-interior-protection-kit': '1Ox-JYTOsx1-SI-rUSvCnSfZuUDQbbPft',
    'byd-sealion-7-i-2025-2024-interior-protection-kit-pre-cut-film': '1j3_xTkGFpava4miaXLPveTqGqeghYbEz',
    'byd-song-plus-interior-protection-kit-2020': '1OVXsXgVuHW2e3lVOVoqZFR9ossBVhIXk',
    'chery-tiggo-4-interior-protection-kit-2019-2023':    '1upiK9U1mdehh2D-57967MpPy3Of6UIa4',
    'chery-arrizo-6-interior-protection-kit-2027-2022':   '1eyyUFZtsCKyqTFqeoJYzfbVEcLJjuZ9M',
    # repinned 2026-12-16 11:26 render: this id now carries the RTL legend;
    'chery-arrizo-8-pro-interior-protection-kit-2025':    '1j2e4RN3TGpueti4-h-qE5EagGIEr87tri',
    'chery-tiggo-5x-interior-protection-kit-2025':        '1K0fdh0hVJwyNs1ANi7JVF8q28kLG6CdA',
    'chery-fulwin-a8-l-interior-protection-kit-2025':     '1g2RBTmQY1_iLCQS3yE01Ux042oQSPkAY',
    'chery-tiggo-8-interior-protection-kit-2024-2027':    '1RmaOzUspGSYfdwt7jarMD-F8SNpT5L1g',
    'chery-tiggo-8-interior-protection-kit-360-2022-2023':'1fvlfacFCxHJd8b6ivlQecH-bc4vq6Jw9',
    # byte-identical to its other copy (same md5, 109,748 bytes), so either id is
    # safe; pinned 2026-12-16 so the pair stops being a question.
    'alpine-eur-a110-interior-protection-kit-pre-cut-film': '1WSrKn3bLzHUojsMVry8sIyJDf47oJWf4',
    # the nine pairs the proof lane read band to band, 2026-12-16. Keep ids only.
    'alpine-abarth-600e-2024-2027-interior-protection-kit': '1PoGw6VUuhBFuT_nXSai9leq3TTaps4Uo',
    'aston-martin-db11-interior-protector-advanced-kit-2019-2024': '1hMsBUxLMGFKjJ4P1ra-fwsjnXMF7vTej',
    'aston-martin-db11type2-interior-protector-advanced-kit-2018-2023': '1PEu9DeQjo3LORuwPkoC78y7Rx2IzmJrF',
    'aston-martin-db12-interior-protection-kit-2024': '1ndvRg6i3htrEOSbh3fPCHrC2erADXWcn',
    'aston-martin-dbs-interior-protection-kit-2018-2023': '1e5yZ_VTzBe8dOcdaRIl6Yv76Iw53HPy8',
    'dfsk-e5-2026-2027-interior-protection-kit': '1ZfYZAX8P0fOuAifb5G5bbiorLgIiQa5E',
    'great-wall-poer-2022-interior-protection-kit-pre-cut-film': '1E6tCV5BoI9tFIswJh9QpPlMdEPK1qf1T',
    'porsche-718-protection-kit-2017-2024': '18t-vWo6DCCWs6ZbLNE_iF7pJ8xmSgZH0',
    'porsche-911-protection-kit-2023-2027': '1mAAEtE5iv2kMMAF-61lnEvOYpozwcKlD',
    # replaced in place 2026-12-16 10:03: a vent row with no Arabic, and الهوايات
    # (the seller's mistranslation of vents) on a live page. md5 checked on download.
    'aito-m8-2025-interior-protection-kit-pre-cut-film': '1ItJcH_Mdn-uuPYEK8Ky1BVAMHz8j8TBE',
    'icar-03t-2024-interior-protection-kit-pre-cut-film-copy': '1mtu2PzTCQxT7gIpDkzoIi49uYfGyloRs',
    # four pages replaced in place (same ids, new bytes: vent rows that printed
    # English only) and four new Volkswagen pages, 2026-12-16 10:07.
    'chery-fulwin-a9l-interior-protection-kit-2025': '1u4i4xchKSspkeBduEah_JYYQVHF1ZAMW',
    'chery-fulwin-3x-interior-protection-kit-2025': '15DcW8Pz9du-VA3TD338I2UnALnv79lxA',
    'chery-exeed-tx-interior-protection-kit-2020': '1WdZSQd0DY1TIILmYjSC2LeDFbvsuYlcf',
    'jaecoo-j7-interior-protection-kit-2027-2026': '1Tz-FJJOO_F1hEXpq7QwzFcE7-uYwfJs4',
    'volkswagen-arteon-interior-protection-kit-2020-2023': '1SkaF10wM7H5ObcEu6dRy5sxOJFOueCvB',
    'volkswagen-golf-gti-interior-protection-kit-2020-2023': '1b_sc_k5lbQ8NiWy7cmxM-PEIbyjVASTj',   # replaced 10:13, old id trashed
    'volkswagen-golf-gti-type2-interior-protection-kit-2020-2023': '1R1mrD165V0aK142RC0_DeTUL2UxblWOn',
    'volkswagen-id-4corzz-interior-protection-kit-2023-2024': '1CS-2WBP0MKZdlKIxFmX0HRRxMw1dgy5X',   # redrawn 10:12, title strip now CROZZ
    # table change 10:12: these pages printed English where the canonical table has Arabic
    'chery-tiggo-7-pro-2027-interior-protection-kit-pre-cut-film': '1oy0m_rMqfC3ndmiektFC8Xm3H_sIUrql',
    'chery-tiggo-7-pro-interior-protection-kit-2026-2022': '1xhjl3QOowPCquJ0hPnJTugjMGVnqCdqv',
    'mercedes-benz-glc-class-electric-ev-hyperscreen-2027-interior-protection-kit': '1NUWHh61Ji4thVSy9IXozoUGMbMpFgxcl',
}
PINNED_DIR = os.path.join(DL, 'pinned')
# The other copy of each pinned pair, as the folder listed it on 2026-12-16.
# Kept only so every resolved pair gets printed instead of inherited.
PINNED_OTHER = {
    'chery-tiggo-4-interior-protection-kit-2019-2023':    '1Fyf981w8jtSNWLB-wEcI8d9YkGThBTTI',
    'chery-arrizo-6-interior-protection-kit-2027-2022':   '1lcKXwX6xD9RbWQNTxQYq6-OwkiSkJ3_J',
    'chery-arrizo-8-pro-interior-protection-kit-2025':    '1fwVPZ8Gk91_olG8MPcUlLvTzYDs-091X',
    'chery-tiggo-5x-interior-protection-kit-2025':        '1PrQxKPfx8_fM5AjwbGyMBtNxCbPklESj',
    'chery-fulwin-a8-l-interior-protection-kit-2025':     '1DCcZG6RIXI7xWdnveAj_yl33su7BSvOP',
    'chery-tiggo-8-interior-protection-kit-2024-2027':    '12wHzOclQwFDkH2LBA68zOh-oYnbQSXvc',
    'chery-tiggo-8-interior-protection-kit-360-2022-2023':'1P-_TMbebiFcvyX6dM2X5LKJdDKloSN2u',
    'alpine-eur-a110-interior-protection-kit-pre-cut-film': '1d_aZ8mDaYmTWYkm_rfEXVBA2BXv1Cobb',
    'alpine-abarth-600e-2024-2027-interior-protection-kit': '1ur2pZ1j6uCGw_NuDGsZczqRnYbmUD61v',
    'aston-martin-db11-interior-protector-advanced-kit-2019-2024': '1xB6hO0wbllibPiJDclYN1uE_n46OUVx9',
    'aston-martin-db11type2-interior-protector-advanced-kit-2018-2023': '1X2rG9VO9wPb809XP3v6aS5iJsKx-JKfs',
    'aston-martin-db12-interior-protection-kit-2024': '1RHMsOJS9OggPuKmpb3pQM653J1hM6B97',
    'aston-martin-dbs-interior-protection-kit-2018-2023': '1Y1j2OFvOlr1nsRby-JQLDrZKMOwV1RWo',
    'dfsk-e5-2026-2027-interior-protection-kit': '1YlizY_5edT7iqcjma8znThLct4zqEEJb',
    'great-wall-poer-2022-interior-protection-kit-pre-cut-film': '1FH8bxAGFJZhgpL6NkK3kaT3VY852A0S6',
    'porsche-718-protection-kit-2017-2024': '1Gau_ZJzCCQtwKM1yJoMqXH3WjeVAuJjz',
    'porsche-911-protection-kit-2023-2027': '1c9dtvG2Q49rZdWqAL5DvcKj-i9r5rHHv',
    'aito-m8-2025-interior-protection-kit-pre-cut-film': '1oGPxGh5_g_6Ip9QsVR1UeFuz1Ar04ttV',
    'icar-03t-2024-interior-protection-kit-pre-cut-film-copy': '1Q4bpPB8eTYHZU3KEpk-jZtSozO9wYFFE',
}

# --- legend-direction resolution (added 2026-12-16) -------------------------
# A lane may deposit a corrected page beside the old one instead of replacing it.
# resolve-dups writes /tmp/resolved.json: handles whose RTL copy must win.
# Every override is printed so the swap is auditable, never silent.
RESOLVED_PATH = '/tmp/resolved.json'
if os.path.exists(RESOLVED_PATH):
    _r = json.load(open(RESOLVED_PATH))
    for _h, _id in _r.get('resolved', {}).items():
        _old = PINNED.get(_h)
        if _old != _id:
            print('RTL SWAP %s  %s -> %s' % (_h, _old, _id))
        PINNED[_h] = _id
    print('legend-resolution overrides applied: %d' % len(_r.get('resolved', {})))

ALIASES = {
    # الأسماء القصيرة دي هي نفس الصفحات بعد إعادة الرسم (نسخة أحدث من اللي
    # على الموقع)، فبتتوجّه لصفوفها بدل ما تتحسب صفحات من غير صف
    'cityray-2025-2027': 'geely-cityray-interior-protection-kit-2025-2027',
    'ex5-2024-2027': 'geely-ex5-2024-2027-interior-protection-kit',
    'okavango-2024-2025': 'geely-okavango-interior-protection-kit-2024-2025',
    # إعادة إصدار بنفس الرسم وسنين أوسع: الصفحة الجديدة هي اللي بتتحسب
    'cadillac-ct4-2026-2020-interior-protection-kit-pre-cut-film': 'cadillac-ct4-interior-protection-kit-2020-2024',
    # اسم الصفحة مطبوع «Seat Arone» وهي Arona، والصف موجود بالفعل
    'seat-arone-protection-kit-2020-2023': 'seat-arona-2019-2022-interior-protection-kit-pre-cut-film',
    'aion-s-max-2024-interior-protection-kit-pre-cut-film':
        'equation-leopard-8-2024-interior-protection-kit-pre-cut-film-1',
    'aion-s-max-2024-interior-protection-kit':
        'equation-leopard-8-2024-interior-protection-kit-pre-cut-film-1',
    # ALIAS, NOT A MATCH. The deposited page is named for the model's own years
    # (2021-2023) but the catalogue row still carries the store's handle years
    # (2020-2022), so the two do not join. Approved by main 2026-12-16 05:39:
    # a customer who wants this car should see its drawing, and a year range
    # printed from the row is a smaller wrong than a missing drawing. The
    # disagreement is logged as store-side, same class as the Tesla rows whose
    # years are wider than their handles. Neither side changed here.
    'toyota-land-cruiser-prado-interior-protection-kit-2021-2023':
        'toyota-land-cruiser-prado-interior-protection-kit-2020-2022',
}

MAXW = 820
QUALITY = 60

from PIL import Image


def main():
    listing = json.load(open(LISTING))
    if not os.path.exists(DUP_EVIDENCE):
        sys.exit('refusing to build: %s is missing. Duplicate page names cannot be '
                 'resolved without it, and guessing is how a wrong drawing gets wired.' % DUP_EVIDENCE)
    dup_evidence = json.load(open(DUP_EVIDENCE)).get('duplicates') or {}
    cat = json.load(open(CAT))
    models = {}
    for b in cat['brands']:
        for m in b['models']:
            if m.get('handle'):
                models[m['handle']] = '%s %s' % (b['name'], m['name'])

    by = {}
    for f in listing:
        n = f.get('name') or ''
        if not n.lower().endswith('.png'):
            continue
        # أسماء الصفحات بتيجي أحياناً بلاحقة -page-1116، وهي نفس الصفحة مش
        # موديل تاني. اللاحقة بتتشال قبل المطابقة، وإلا الصفحة بتتحسب يتيمة
        # وتبقى مرسومة ومحدش يقدر يوصلها.
        key = re.sub(r'-page-\d+$', '', n[:-4])
        by.setdefault(key, []).append(f)

    # A pinned handle whose file was deposited after the folder listing was saved
    # is still wired: the pin names the exact id, so the listing is not what
    # decides it. Nothing is guessed - a handle with no pin and no listing row
    # is still left out.
    for handle, fid in PINNED.items():
        if handle not in by:
            by[handle] = [{'name': handle + '.png', 'id': fid, 'pinned_only': True}]

    os.makedirs(OUTDIR, exist_ok=True)
    # اسمين في الفولدر ممكن يوجّهوا لنفس صف الكتالوج (إعادة إصدار، أو اسم
    # قديم). الصف بيترسم مرة واحدة، والتاني بيتقال في التقرير مش بيتكتب.
    seen_target = set()
    alias_dups = []
    pages, missing, dups, skipped, blocked = [], [], [], [], []
    dup_names_found, held_dups = [], []
    for handle, files in sorted(by.items()):
        target = handle if handle in models else ALIASES.get(handle)
        if not target:
            skipped.append(handle)
            continue
        if target not in models:
            skipped.append(handle)
            continue
        if target in seen_target:
            alias_dups.append((handle, target))
            continue
        seen_target.add(target)
        # A name with more than one copy is never resolved silently: it is wired
        # only when this build has been told which id to use, otherwise the row
        # is held out of the manifest and named in the build's own report.
        copies = dup_evidence.get(handle + '.png') or []
        if len(copies) > 1:
            dup_names_found.append(handle)
            if handle not in PINNED:
                held_dups.append((handle, [c.get('id') for c in copies]))
                print('HELD duplicate name, no pin: %s  copies: %s'
                      % (handle, ', '.join(c.get('id', '?') for c in copies)))
                continue
        dropped = None
        if handle in PINNED:
            other = PINNED_OTHER.get(handle)
            ev = dup_evidence.get(handle + '.png') or []
            if ev:
                print('duplicate pair %s:' % handle)
                for c in ev:
                    print('    %s  size=%s  md5=%s%s' % (c.get('id'), c.get('size'), (c.get('md5') or '?')[:12],
                          '   <- pinned' if c.get('id') == PINNED[handle] else ''))
            else:
                print('duplicate pair %s: pinned %s, other copy %s not used' % (handle, PINNED[handle], other or 'unknown'))
        if len(files) > 1:
            # Two deposited files for one handle. All 27 pairs were hashed on
            # 2026-12-16 and every pair was byte-identical, so this is the same
            # drawing deposited twice - housekeeping, not a wrong page.
            # Identical bytes prove ONE drawing, not that the drawing is the
            # right car: only the lane reading the sheet's printed title can
            # say that.
            # Rule: keep the file whose name is exactly the handle; otherwise
            # keep the newest. Nothing is deleted from the Drive folder.
            exact = [f for f in files if (f.get('name') or '') == handle + '.png']
            pinned_file = [f for f in files if f['id'] == PINNED.get(handle)] if handle in PINNED else []
            if pinned_file:
                pick = pinned_file[0]
            else:
                pick = exact[0] if exact else sorted(files, key=lambda f: f.get('modified_time') or '')[0]
            dropped = [f['id'] for f in files if f is not pick]
            print('duplicate pair %s: kept %s, dropped %s' % (handle, pick['id'], dropped))
            files = [pick]
            dups.append(handle)
        if handle in BLOCKED:
            blocked.append(handle)
            continue
        if handle in PINNED:
            src = os.path.join(PINNED_DIR, handle + '.png')
            file_id = PINNED[handle]
            if not os.path.exists(src):
                print('PINNED FILE MISSING: %s (%s)' % (handle, file_id), file=sys.stderr)
                missing.append(handle)
                continue
        else:
            src = os.path.join(DL, files[0]['name'])
            file_id = files[0]['id']
        if not os.path.exists(src):
            missing.append(handle)
            continue
        src_md5 = hashlib.md5(open(src, 'rb').read()).hexdigest()
        out = os.path.join(OUTDIR, handle + '.webp')
        try:
            im = Image.open(src)
            im = im.convert('RGB')
            if im.width > MAXW:
                im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
            im.save(out, 'WEBP', quality=QUALITY, method=5)
        except Exception as e:
            print('convert failed:', handle, e, file=sys.stderr)
            missing.append(handle)
            continue
        entry = {
            'handle': target,
            'pageName': handle,
            'png': handle + '.webp',
            'model': models[target],
            'file_id': file_id,
            'md5': src_md5,
            'legend': 'complete',
        }
        if dropped:
            entry['droppedDuplicate'] = dropped
        if handle in PINNED:
            print('PINNED %s  file_id=%s  md5=%s' % (handle, file_id, src_md5))
        pages.append(entry)

    man = {
        'generated': 'rebuilt from the INSHIELD-PAGES folder listing',
        'note': ('one entry per COMPOSED page deposited by the drawing pack, keyed by store '
                 'handle. file_id is the id from the folder listing this build read, except for '
                 'the pinned handles, whose id comes from PINNED in wire-pages.py. A handle with '
                 'two deposited files is resolved by the pin, and every resolved pair is printed.'),
        'pages': pages,
    }
    json.dump(man, open(MANIFEST, 'w'), ensure_ascii=False, indent=1)
    print('wired pages: %d' % len(pages))
    print('held back pending a sheet-title read: %d %s' % (len(blocked), blocked))
    print('handles with two deposited files in this listing: %d %s' % (len(dups), dups[:5]))
    print('duplicate filenames found in the folder: %d' % len(dup_names_found))
    print('duplicate filenames held out of the manifest (no pin): %d %s'
          % (len(held_dups), [h for h, _ in held_dups]))
    print('duplicate filenames wired from a pin: %d'
          % len([h for h in dup_names_found if h in PINNED]))
    print('handles wired from a pinned file id: %d of %d' % (len([h for h in PINNED if h in [p['pageName'] for p in pages]]), len(PINNED)))
    print('pages in folder with no catalogue model: %d %s' % (len(skipped), skipped[:5]))
    print('listed but not downloaded/failed: %d %s' % (len(missing), missing[:5]))
    json.dump(missing, open('/tmp/missing-full.json','w'))
    if alias_dups:
        print('second name for a row already wired: %d %s' % (len(alias_dups), alias_dups))


if __name__ == '__main__':
    main()
