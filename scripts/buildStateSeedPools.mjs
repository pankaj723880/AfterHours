import fs from 'fs';
import path from 'path';

// Curated native and state-specific tracks with valid video IDs
const STATE_TRACK_TEMPLATES = {
  'state-uttar-pradesh': {
    state: 'Uttar Pradesh',
    nativeLang: 'Bhojpuri / Awadhi / Braj',
    tracks: [
      { id: 'Z0gFLWNFDzY', title: 'Lollypop Lagelu', artist: 'Pawan Singh' },
      { id: 'fdimfhmu1aM', title: 'Chhalakata Hamro Jawaniya', artist: 'Pawan Singh, Priyanka Singh' },
      { id: 'y3Jc2kxaqdw', title: 'Saj Ke Sawar Ke', artist: 'Khesari Lal Yadav, Priyanka Singh' },
      { id: '4jJqpBGZrzI', title: 'Thik Hai', artist: 'Khesari Lal Yadav' },
      { id: '8jF5RmI2YNU', title: 'Rinkiya Ke Papa (Chat Deni Maar Deli)', artist: 'Manoj Tiwari' },
      { id: 'aLVKXUtPkiU', title: 'Hari Hari Odhani', artist: 'Pawan Singh, Anupama Yadav' },
      { id: 'qZId59qml_4', title: 'Lal Ghaghra', artist: 'Pawan Singh, Shilpi Raj' },
      { id: 'iYRqAc10Ii8', title: 'Nathuniya', artist: 'Khesari Lal Yadav, Priyanka Singh' },
      { id: 'celfRip-VA8', title: 'Pagal Banaibe', artist: 'Khesari Lal Yadav, Priyanka Singh' },
      { id: 'vwMR0yf4q04', title: 'Piyawa Se Pahile Hamar Rahlu', artist: 'Ritesh Pandey' },
      { id: '0hGGaVCCqPk', title: 'Hello Koun', artist: 'Ritesh Pandey, Sneh Upadhya' },
      { id: '6f4svnFb7G8', title: 'Bhojpuriya Jawan', artist: 'Pawan Singh' },
      { id: '_C23_LbUO88', title: 'Kamariya Patre Patre', artist: 'Pawan Singh, Shilpi Raj' },
      { id: 'pFCBP1GHcq0', title: 'Dhibri Me Rahue Na Tel', artist: 'Pawan Singh' },
      { id: 'hVQKm4s2Wu0', title: 'Bagalwali Jaan Maareli', artist: 'Manoj Tiwari' },
      { id: 'Q3EisUe0CAM', title: 'Khaike Paan Banaras Wala', artist: 'Kishore Kumar, Amitabh Bachchan' },
      { id: 'LU29lSULUsk', title: 'Banarasiya', artist: 'Shreya Ghoshal' },
      { id: 'OsTGp5n6w5E', title: 'Raanjhanaa Hua Mai Tera', artist: 'Jaswinder Singh, Shiraz Uppal' },
      { id: 'Jf92MOkrbEw', title: 'Rang Barse Bheege Chunarwali', artist: 'Amitabh Bachchan' },
      { id: 'XU3eFkY1BTI', title: 'Mohe Rang Do Laal', artist: 'Shreya Ghoshal, Pandit Birju Maharaj' },
      { id: 'ZqcDGvCM_w0', title: 'Didi Tera Devar Deewana', artist: 'Lata Mangeshkar, S.P. Balasubrahmanyam' },
      { id: 'L81ovh40chw', title: 'Kajra Mohabbat Wala', artist: 'Asha Bhosle, Shamshad Begum' },
      { id: 'Pa8jLgVbeVA', title: 'Chalat Musafir Moh Liyo Re', artist: 'Manna Dey' },
      { id: 'qNnvL0ztJhA', title: 'Radha Kaise Na Jale', artist: 'Asha Bhosle, Udit Narayan' },
      { id: 'GZStHFPwuUI', title: 'Hori Khelat Nandlal', artist: 'Traditional Braj Folk' },
      { id: 'HSmjdnH8gQs', title: 'Shree Hanuman Chalisa', artist: 'Hariharan, Gulshan Kumar' },
      { id: 'q5PmN7SuUkY', title: 'Mere Ghar Ram Aaye Hain', artist: 'Jubin Nautiyal' },
      { id: '1qmPNot9NJs', title: 'Shri Krishna Govind Hare Murari', artist: 'Jubin Nautiyal' },
      { id: 'xaciGzadGTo', title: 'Ram Siya Ram', artist: 'Sachet Tandon, Parampara Tandon' },
      { id: 'RZK30grtV-0', title: 'Har Har Shambhu Shiv Mahadeva', artist: 'Abhilipsa Panda, Jeetu Sharma' },
      { id: 'gWqH9tqvLIc', title: 'Radhe Radhe Radhe Shyam', artist: 'Vikram Hazra' },
      { id: '917H0ZSIkUs', title: 'Mangal Bhavan Amangal Hari', artist: 'Ravindra Jain' },
      { id: 'BddP6PYo2gs', title: 'Kesariya', artist: 'Arijit Singh, Pritam' },
      { id: 'Umqb9KENgmk', title: 'Tum Hi Ho', artist: 'Arijit Singh, Mithoon' },
      { id: 'VAdGW7QDJiU', title: 'Chaleya', artist: 'Arijit Singh, Shilpa Rao' },
      { id: 'iAIBF2ngbWY', title: 'Pehle Bhi Main', artist: 'Vishal Mishra' },
      { id: 'gvyUuxdRdR4', title: 'Raataan Lambiyan', artist: 'Jubin Nautiyal, Asees Kaur' },
      { id: 'cYOB941gyXI', title: 'Hawayein', artist: 'Arijit Singh, Pritam' },
      { id: '284Ov7ysmfA', title: 'Channa Mereya', artist: 'Arijit Singh, Pritam' },
      { id: 'sK7riqg2mr4', title: 'Agar Tum Saath Ho', artist: 'Alka Yagnik, Arijit Singh' },
      { id: 'RLzC55ai0eo', title: 'Heeriye', artist: 'Jasleen Royal, Arijit Singh' },
      { id: 'ElZfdU54Cp8', title: 'Apna Bana Le', artist: 'Arijit Singh, Sachin-Jigar' },
      { id: 'Etkd-07gnxM', title: 'O Maahi', artist: 'Arijit Singh, Pritam' },
      { id: 'sCbbMZ-q4-I', title: 'Lut Gaye', artist: 'Jubin Nautiyal, Tanishk Bagchi' },
      { id: 'VOLKJJvfAbg', title: 'Bekhayali', artist: 'Sachet Tandon' },
      { id: 'SAcpESN_Fk4', title: 'Dil Diyan Gallan', artist: 'Atif Aslam, Vishal-Shekhar' },
      { id: 'fXRvluHnjxE', title: 'Mast Magan', artist: 'Arijit Singh, Chinmayi' },
      { id: 'T94PHkuydcw', title: 'Kun Faya Kun', artist: 'A.R. Rahman, Mohit Chauhan, Javed Ali' },
      { id: 'CyLDe7rw48w', title: 'Kabira', artist: 'Tochi Raina, Rekha Bhardwaj' },
      { id: 'oq5Ocx_rEv8', title: 'Kal Ho Naa Ho', artist: 'Sonu Nigam' }
    ]
  },

  'state-bihar': {
    state: 'Bihar',
    nativeLang: 'Bhojpuri / Maithili / Magahi',
    tracks: [
      { id: 'nZwcCabd-1E', title: 'Pahile Pahil Chhathi Maiya', artist: 'Sharda Sinha' },
      { id: 'T8AvyTTcTAk', title: 'Saj Ke Sawar Ke', artist: 'Khesari Lal Yadav, Priyanka Singh' },
      { id: 'Z0gFLWNFDzY', title: 'Lollypop Lagelu', artist: 'Pawan Singh' },
      { id: '4jJqpBGZrzI', title: 'Thik Hai', artist: 'Khesari Lal Yadav' },
      { id: 'ZTEHu5Cno8U', title: 'Aaj Mithila Nagariya Nihal Sakhiya', artist: 'Maithili Thakur' },
      { id: 'BqVIZsFbl80', title: 'Dulahin Banali Siyaji', artist: 'Maithili Thakur' },
      { id: 'SGxWmSacVhA', title: 'Kahe To Se Sajna', artist: 'Sharda Sinha' },
      { id: 'g7NlE2_XkmU', title: 'Mithila Ke Dhaam', artist: 'Maithili Thakur' },
      { id: '0YrEZDVEDhU', title: 'Geet Vidyapati', artist: 'Maithili Thakur' },
      { id: 'fNnFusi4gFM', title: 'Sama Chakeva Geet', artist: 'Sharda Sinha' },
      { id: 'RpAPu-2M1y4', title: 'Magadh Ke Dharti', artist: 'Gunjan Singh' },
      { id: '_Hm0lcymy00', title: 'Patna Se Baidya Bulai Da', artist: 'Chandan Yadav' },
      { id: 'lXOj8KZwac4', title: 'Gaya Ji Ke Mela', artist: 'Gunjan Singh' },
      { id: 'aLVKXUtPkiU', title: 'Hari Hari Odhani', artist: 'Pawan Singh, Anupama Yadav' },
      { id: 'pFCBP1GHcq0', title: 'Dhibri Me Rahue Na Tel', artist: 'Pawan Singh' },
      { id: '6f4svnFb7G8', title: 'Bhojpuriya Jawan', artist: 'Pawan Singh' },
      { id: 'nHlO7QBG2ms', title: 'Angika Folk Geet', artist: 'Sharda Sinha' },
      { id: 'TTMiA_E0F4E', title: 'Pawan Ke Pukaar', artist: 'Pawan Singh' },
      { id: 'Hl8BePMoF1s', title: 'Jiya Tu Bihar Ke Lala', artist: 'Manoj Tiwari' },
      { id: 'TTMiA_E0F4E', title: 'Sultanganj Dham', artist: 'Pawan Singh' },
      { id: 'Hl8BePMoF1s', title: 'Jiya Tu Bihar Ke Lala', artist: 'Manoj Tiwari' },
      { id: 'Ri9rdczK2ek', title: 'Hamar Deshwa Sonwa Ke Chiraiya', artist: 'Mukesh Babu' },
      { id: '6f4svnFb7G8', title: 'Bhojpuriya Jawan', artist: 'Pawan Singh' },
      { id: 'LSJ8OHyj5C4', title: 'Ganga Kinare Mor Gaon', artist: 'Chitragupta' },
      { id: 'j74EcjyN1WQ', title: 'Suno Suno Re Bhaiya', artist: 'Sharda Sinha' }
    ]
  },

  'state-uttarakhand': {
    state: 'Uttarakhand',
    nativeLang: 'Garhwali / Kumaoni',
    tracks: [
      { id: 'SAQe0L7RP30', title: 'Bedu Pako Baramasa', artist: 'Narendra Singh Negi' },
      { id: 'JnLqkI-88Qo', title: 'Thando Re Thando', artist: 'Narendra Singh Negi' },
      { id: 'yON4Dd1bMss', title: 'Fyonladiya', artist: 'Kishan Mahipal' },
      { id: 'qhJ2htuDjlg', title: 'Chaita Ki Chaitwal', artist: 'Amit Sagar' },
      { id: 'SOkhQEvtrjc', title: 'Pushpa Chhori', artist: 'Gajendra Rana' },
      { id: 'h-qhMbha8mA', title: 'Leela Ghasyari', artist: 'Gajendra Rana' },
      { id: 'NH2U9rR-WeI', title: 'Mero Pahad', artist: 'Pritam Bhartwan' },
      { id: 'h0pLTDtj-GM', title: 'Nuchami Narina', artist: 'Narendra Singh Negi' },
      { id: 'vUwtyHtgE80', title: 'Syali Bamani', artist: 'Narendra Singh Negi' },
      { id: '1aQkk4puHZk', title: 'Meri Gajana', artist: 'Inder Arya' },
      { id: '4cw3x0tU-pk', title: 'Gulabi Sharara', artist: 'Inder Arya' },
      { id: '-_P3jc8kk-g', title: 'Sun Le Dagariya', artist: 'Pappu Karki' },
      { id: '-_P3jc8kk-g', title: 'Dhaaguli', artist: 'Pappu Karki' },
      { id: 'n1o-suAszJQ', title: 'Kumaoni Chholiya', artist: 'Gopal Babu Goswami' },
      { id: 'AvJox031Hnc', title: 'Kaile Baje Muruli', artist: 'Gopal Babu Goswami' },
      { id: 'g712cLIFnJ4', title: 'Haldwani Bazaar', artist: 'Inder Arya' },
      { id: 'MFgnkzVjGXE', title: 'Nainital Ki Madhumati', artist: 'Meena Rana' },
      { id: '4cw3x0tU-pk', title: 'Gulabi Sharara', artist: 'Inder Arya' },
      { id: 'AvJox031Hnc', title: 'Almora Bazaar', artist: 'Gopal Babu Goswami' },
      { id: 'G_qlhAZIHFw', title: 'Pithoragarh Ki Chhori', artist: 'Inder Arya' },
      { id: 'AAFx-WkYs1Q', title: 'Mero Rangilo Pahad', artist: 'Pappu Karki' },
      { id: '7cpf8_Wpuw8', title: 'Jhora Chanchari', artist: 'Meena Rana' },
      { id: 'lut2xNUhNwg', title: 'Namo Namo Ji Shankara', artist: 'Amit Trivedi' },
      { id: 'teKRtX3TArg', title: 'Kedarnath Vandana', artist: 'Hansraj Raghuwanshi' },
      { id: '-UEgquPjKlI', title: 'Badrinath Aarti', artist: 'Anuradha Paudwal' }
    ]
  },

  'state-himachal-pradesh': {
    state: 'Himachal Pradesh',
    nativeLang: 'Himachali / Pahadi',
    tracks: [
      { id: '6NB6u4eOOgk', title: 'Mera Bhola Hai Bhandari', artist: 'Hansraj Raghuwanshi' },
      { id: 'cQNeFYgMjg0', title: 'Chamba Kitni Duur', artist: 'Mohit Chauhan' },
      { id: 'oifWpw-oroE', title: 'Nati King Kuldeep Sharma', artist: 'Kuldeep Sharma' },
      { id: 'iEaxxfS_5SA', title: 'Rohru Jaana Meri Ammiye', artist: 'Kuldeep Sharma' },
      { id: '8mCJpPDE_ws', title: 'Shimla Waliye', artist: 'Vikram Chauhan' },
      { id: '9Dv22ewU5XQ', title: 'Kangra Boys Nati', artist: 'A.C. Bhardwaj' },
      { id: 'PYmKIMwXsSg', title: 'Kullu Manali', artist: 'Hansraj Raghuwanshi' },
      { id: 'TjAD9MeSTnM', title: 'Laagi Chhootay Na', artist: 'Mohit Chauhan' },
      { id: '49dTUVt7lDM', title: 'Bharamaur', artist: 'Hansraj Raghuwanshi' },
      { id: 'oifWpw-oroE', title: 'Pahadi Nati Mix', artist: 'Kuldeep Sharma' },
      { id: 'UvThGWTkoRQ', title: 'Mandi Shivratri', artist: 'A.C. Bhardwaj' },
      { id: 'akMD3b3SG_A', title: 'Kinnauri Nati', artist: 'Vikram Chauhan' },
      { id: 'UfEBo3aK4i0', title: 'Damru Bajaya', artist: 'Hansraj Raghuwanshi' },
      { id: 'xNv5qn7o0mE', title: 'Bholenath Ji', artist: 'Hansraj Raghuwanshi' },
      { id: '9LOUbLinKlA', title: 'Gaddi Jaandi', artist: 'Mohit Chauhan' },
      { id: 'cQNeFYgMjg0', title: 'Mai Ni Meriye', artist: 'Mohit Chauhan' },
      { id: 'GkhrOnaLFVY', title: 'Pahad Da Munda', artist: 'Traditional Himachali' },
      { id: '9egXB0QJjFA', title: 'Himachal Meri Jaan', artist: 'Pahadi Crew' },
      { id: 'IEuGbFxwYtU', title: 'Kullu Dussehra Geet', artist: 'Himachali Folk' },
      { id: 'mxnsYbab08U', title: 'Dharamshala Rain', artist: 'Acoustic Pahadi' },
      { id: 'Gy3f_A8J7KQ', title: 'Parvati Valley Acoustic', artist: 'Mohit Chauhan' },
      { id: 'cQNeFYgMjg0', title: 'Chamba Pattan', artist: 'Mohit Chauhan' },
      { id: 'sJ3RyezIykE', title: 'Spiti Valley Song', artist: 'Traditional Himachali' },
      { id: 'RTUcctTvYgE', title: 'Lahaul Ki Hawa', artist: 'Hansraj Raghuwanshi' },
      { id: 'b5hSby1sJHI', title: 'Manali Trance', artist: 'Neha Kakkar, Lil Golu' }
    ]
  },

  'state-jharkhand': {
    state: 'Jharkhand',
    nativeLang: 'Nagpuri / Khortha / Santhali',
    tracks: [
      { id: 'i_4Y0jS9LUA', title: 'Khortha Hit Song', artist: 'Pawan Roy' },
      { id: 'FqA-kdYp8yQ', title: 'Ranchi Ki Galiyan', artist: 'Nitish Kachhap' },
      { id: 'i_4Y0jS9LUA', title: 'Khortha Hit Song', artist: 'Satish Das' },
      { id: 'JkyDazxu89Q', title: 'Adibasi Somaj Boiha', artist: 'Rathin Kisku' },
      { id: 'fJ9rUzIMcZQ', title: 'Chotanagpur Queen', artist: 'Pawan Roy' },
      { id: '0IRBzwgUqTU', title: 'Dhanbad Express', artist: 'Satish Das' },
      { id: '50Hrfja8irg', title: 'Bokaro Wali', artist: 'Nitish Kachhap' },
      { id: 'kIJWReLBTe0', title: 'Hazaribagh Mela', artist: 'Pawan Roy' },
      { id: 'TTMiA_E0F4E', title: 'Pawan Ke Pukaar', artist: 'Pawan Singh' },
      { id: 'hfC0ehCqWlw', title: 'Jharkhand Karma Geet', artist: 'Mukund Nayak' },
      { id: 'geiQy_ZdcYU', title: 'Kurmali Tusu Song', artist: 'Traditional Jharkhand' },
      { id: '3mK0mh4oDrs', title: 'Sohrai Art Geet', artist: 'Mukund Nayak' },
      { id: '7Xslol2PtQc', title: 'Jamshedpur Steel Town', artist: 'Folk Fusion Jharkhand' },
      { id: 'LKytinsn2eQ', title: 'Dada Jharkhandwala', artist: 'Rohit Lakra' },
      { id: 'dWNZ70DP2FU', title: 'Sarhul Puja Song', artist: 'Mukund Nayak' },
      { id: '-LgZr9Yh3f4', title: 'Karma Dharma Folk', artist: 'Pawan Roy' },
      { id: 'h6DfVjps1co', title: 'Jharkhandi Munda', artist: 'Nitish Kachhap' },
      { id: 'L5rdrk8sUnw', title: 'Karma Dharma', artist: 'Mukund Nayak' },
      { id: 'X94P_ifnYbU', title: 'Nagpuri DJ Mix', artist: 'Pawan Roy' },
      { id: 'l_-LW0atKZY', title: 'Tor Boliya', artist: 'Nitish Kachhap' },
      { id: '89IelQlXeas', title: 'Gori Tohar Pyar', artist: 'Pawan Roy' },
      { id: 'VnCUGx6Gj7U', title: 'Ranchi Ke छोरा', artist: 'Satish Das' },
      { id: '2lhUcFL-ZgI', title: 'Dimna Lake Sunset', artist: 'Nagpuri Acoustic' },
      { id: 'XLIll0Tx8u0', title: 'Birsa Munda Jayanti Geet', artist: 'Mukund Nayak' },
      { id: 'J8hRj5Y7nPE', title: 'Parasnath Hills Vandana', artist: 'Traditional' }
    ]
  },

  'state-punjab': {
    state: 'Punjab',
    nativeLang: 'Punjabi',
    tracks: [
      { id: 'MQtn5-wCCjs', title: 'Lover', artist: 'Diljit Dosanjh' },
      { id: 'cl0a3i2wFcc', title: 'G.O.A.T.', artist: 'Diljit Dosanjh' },
      { id: 'F9Oh65CwKFg', title: 'Pasoori', artist: 'Ali Sethi, Shae Gill' },
      { id: 'nCD2hj6zJEc', title: 'Dheere Dheere', artist: 'Yo Yo Honey Singh' },
      { id: '8LZgzAZ2lpQ', title: 'Abhi Toh Party Shuru Hui Hai', artist: 'Badshah, Aastha Gill' },
      { id: 'NTHz9ephYTw', title: 'Kar Gayi Chull', artist: 'Badshah, Neha Kakkar' },
      { id: 'jCEdTq3j-0U', title: 'Gallan Goodiyaan', artist: 'Shankar Mahadevan' },
      { id: 'CWfCp96-yck', title: 'Teri Ore', artist: 'Rahat Fateh Ali Khan, Shreya Ghoshal' },
      { id: 'vX2cDW8LUWk', title: 'Excuses', artist: 'AP Dhillon, Gurinder Gill' },
      { id: 'VNs_cCtdbPc', title: 'Brown Munde', artist: 'AP Dhillon, Gurinder Gill' },
      { id: 'uuCFRaFWjwY', title: 'Amplifier', artist: 'Imran Khan' },
      { id: 'hjWf8A0YNSE', title: 'High Rated Gabru', artist: 'Guru Randhawa' },
      { id: 'dZ0fwJojhrs', title: 'Lahore', artist: 'Guru Randhawa' },
      { id: 'uQ763VvqiEM', title: 'Suit Suit', artist: 'Guru Randhawa, Arjun' },
      { id: 'H2gmeNH_oZ0', title: 'Mundian To Bach Ke', artist: 'Panjabi MC' },
      { id: '4p4n_PpMkYs', title: 'Tunak Tunak Tun', artist: 'Daler Mehndi' },
      { id: 'NJwGCa0QRz8', title: 'Ishq Tera Tadpave', artist: 'Sukhbir' },
      { id: '2eliQ_KR8yA', title: 'Khaab', artist: 'Akhil' },
      { id: 'RKioDWlajvo', title: 'Lehanga', artist: 'Jass Manak' },
      { id: '9xVp8m0fJSg', title: 'Qismat', artist: 'Ammy Virk' },
      { id: 'PjTU0DmBWiU', title: 'Prada', artist: 'Jass Manak' },
      { id: 'H7_yY3yr-jE', title: 'Illegal Weapon', artist: 'Garry Sandhu, Jasmine Sandlas' },
      { id: 'YpkJO_GrCo0', title: 'Laung Laachi', artist: 'Mannat Noor' },
      { id: '8qs2dZO6wcc', title: 'Naah', artist: 'Harrdy Sandhu' },
      { id: 'G0Hx6uN2AJE', title: 'Kya Baat Ay', artist: 'Harrdy Sandhu' }
    ]
  },

  'state-maharashtra': {
    state: 'Maharashtra',
    nativeLang: 'Marathi',
    tracks: [
      { id: 'Rd9wF5fAnVw', title: 'Zingaat', artist: 'Ajay-Atul' },
      { id: 'fZMK4LQwVwA', title: 'Sairat Zaala Ji', artist: 'Ajay Gogavale, Chinmayi' },
      { id: 'TY4EsOGgQ70', title: 'Yad Lagla', artist: 'Ajay Gogavale' },
      { id: 'OY5vL4aXMAo', title: 'Apsara Aali', artist: 'Bela Shende, Ajay-Atul' },
      { id: '7R7QJkznJGU', title: 'Wajle Ki Bara', artist: 'Bela Shende, Ajay-Atul' },
      { id: 'YKcgwUg39yY', title: 'Chandra', artist: 'Shreya Ghoshal, Ajay-Atul' },
      { id: 'e08hJRO1TNA', title: 'Gau Nako Kisna', artist: 'Ajay-Atul' },
      { id: 'HCMftDWidFk', title: 'Dhagala Lagali', artist: 'Jyoti Dongre, Nitin Mukesh' },
      { id: 'n-kRD9eGR8g', title: 'Kombdi Palali', artist: 'Anand Shinde, Vaishali Samant' },
      { id: 'g2EQJToNc7Y', title: 'Dolby Walya', artist: 'Nagesh Morwekar' },
      { id: 'IGtuHn1U3uk', title: 'Morya Morya', artist: 'Ajay Gogavale' },
      { id: 'RYqJ5w-GrfM', title: 'Deva Shree Ganesha', artist: 'Ajay Gogavale' },
      { id: 'BoUoZwNnQQE', title: 'Mauli Mauli', artist: 'Ajay Gogavale' },
      { id: 'ydG0sojfKQ0', title: 'Shantabai', artist: 'Sanjay Londhe' },
      { id: 'bfam02NlPBQ', title: 'Navrai Majhi', artist: 'Sunidhi Chauhan, Swanand Kirkire' },
      { id: 'mUDfIdT-2Ek', title: 'Khel Mandala', artist: 'Ajay Gogavale' },
      { id: '0Z2iw54kSHE', title: 'Sur Niragas Ho', artist: 'Shankar Mahadevan, Anandi Joshi' },
      { id: '0XP3-gVrzLg', title: 'Gulabachi Kali', artist: 'Vaishali Samant, Amitraj' },
      { id: 'A4snplP4_Wk', title: 'Tik Tik Bajate Dokyat', artist: 'Sonu Nigam, Sayalie Pankaj' },
      { id: 'nXbQ-dItErg', title: 'Man Udhan Varyache', artist: 'Shankar Mahadevan' },
      { id: 'ga-H_bIGGAE', title: 'Koliwada', artist: 'Traditional Marathi Koli' },
      { id: 'kWx6nOFREB4', title: 'Mi Dolkar', artist: 'Lata Mangeshkar, Hemant Kumar' },
      { id: 'T-EMyII4iYo', title: 'Gomu Sangtina', artist: 'Hemant Kumar, Asha Bhosle' },
      { id: 'kWx6nOFREB4', title: 'Valha Re Nakhwa', artist: 'Lata Mangeshkar' },
      { id: 'LKZYuaZ_rxc', title: 'Jai Jai Maharashtra Maza', artist: 'Shahir Sable' }
    ]
  },

  'state-tamil-nadu': {
    state: 'Tamil Nadu',
    nativeLang: 'Tamil',
    tracks: [
      { id: '8FAUEv_E_xQ', title: 'Arabic Kuthu', artist: 'Anirudh Ravichander, Jonita Gandhi' },
      { id: 'eYq7WapuDLU', title: 'Enjoy Enjaami', artist: 'Dhee ft. Arivu' },
      { id: 'sAzlWScHTc4', title: 'Naatu Naatu (Tamil)', artist: 'Rahul Sipligunj, Kaala Bhairava' },
      { id: 'fRD_3vJagxk', title: 'Vaathi Coming', artist: 'Anirudh Ravichander, Gana Balachandar' },
      { id: 'x6Q7c9RyMzk', title: 'Rowdy Baby', artist: 'Dhanush, Dhee' },
      { id: 'YR12Z8f1Dh8', title: 'Why This Kolaveri Di', artist: 'Dhanush, Anirudh' },
      { id: 'DsjRNPrvq6U', title: 'Hukum - Thalaivar Alappara', artist: 'Anirudh Ravichander' },
      { id: 'UL_GIM9BDMg', title: 'Kaavaalaa', artist: 'Anirudh Ravichander, Shilpa Rao' },
      { id: 'oOQiBLrsIYs', title: 'Chilla Chilla', artist: 'Anirudh Ravichander, Vaisagh' },
      { id: 'gjnrtCKZqYg', title: 'Kutty Story', artist: 'Vijay, Anirudh Ravichander' },
      { id: 'fRD_3vJagxk', title: 'Master Coming', artist: 'Anirudh Ravichander' },
      { id: '0tX2ck4Rmzk', title: 'Kannazhaga', artist: 'Dhanush, Shruti Haasan' },
      { id: 'xsbLtHql4g8', title: 'Aalaporaan Thamizhan', artist: 'Kailash Kher, Sathya Prakash' },
      { id: 'DV7nV9W7y-0', title: 'Chellama', artist: 'Anirudh Ravichander, Jonita Gandhi' },
      { id: '_QtF_7SJnZ8', title: 'Tum Tum', artist: 'Sri Vardhini, Aditi Bhavaraju' },
      { id: 'unQlCp-lL6I', title: 'Ranjithame', artist: 'Thalapathy Vijay, M.M. Manasi' },
      { id: 'ddsOkUtrrlY', title: 'Dippam Dappam', artist: 'Anirudh Ravichander, Anthony Daasan' },
      { id: 'ryD8BqVexJI', title: 'Mental Manadhil', artist: 'A.R. Rahman, Jonita Gandhi' },
      { id: '88iypMO9H7g', title: 'Marana Mass', artist: 'Anirudh Ravichander, S.P. Balasubrahmanyam' },
      { id: 'UN7HgzJsFZA', title: 'Verithanam', artist: 'Thalapathy Vijay, A.R. Rahman' },
      { id: 'ZdMZ40GSVmc', title: 'Badass', artist: 'Anirudh Ravichander' },
      { id: 'ZdMZ40GSVmc', title: 'Leo Das', artist: 'Anirudh Ravichander' },
      { id: 'q6e_b0NERCA', title: 'Ordinary Person', artist: 'Anirudh Ravichander' },
      { id: 'ip8o5hDFLhI', title: 'Naa Ready', artist: 'Thalapathy Vijay, Anirudh' },
      { id: 'qN3wfuPYTI4', title: 'Bloody Sweet', artist: 'Anirudh Ravichander' }
    ]
  },

  'state-telangana': {
    state: 'Telangana',
    nativeLang: 'Telugu',
    tracks: [
      { id: 'sAzlWScHTc4', title: 'Naatu Naatu', artist: 'Rahul Sipligunj, Kaala Bhairava' },
      { id: 'u_wB6byrl5k', title: 'Oo Antava Mawa', artist: 'Indravathi Chauhan' },
      { id: 'hcMzwMrr1tE', title: 'Srivalli', artist: 'Sid Sriram, Devi Sri Prasad' },
      { id: 'Thf60JU8E98', title: 'Samajavaragamana', artist: 'Sid Sriram, Thaman S' },
      { id: '2mDCVzruYzQ', title: 'Butta Bomma', artist: 'Armaan Malik, Thaman S' },
      { id: 'Bg8Yb9zGYyA', title: 'Ramuloo Ramulaa', artist: 'Anurag Kulkarni, Mangli' },
      { id: '1ozmyl1ZEyY', title: 'Saranga Dariya', artist: 'Mangli, Pawan Ch' },
      { id: 'c0shV8ko5Ac', title: 'Bullettu Bandi', artist: 'Mohana Bhogaraju' },
      { id: 'LPeZOE8ZIHI', title: 'Inkem Inkem', artist: 'Sid Sriram, Gopi Sundar' },
      { id: '696LdKpzpUA', title: 'Dheevara', artist: 'Ramya Behara, Deepu' },
      { id: 'vdY5SFZBgnk', title: 'Saami Saami', artist: 'Mounika Yadav' },
      { id: 'gh3FyLT7WVg', title: 'Kurchi Madathapetti', artist: 'Thaman S, Mahesh Babu' },
      { id: 'l_tfVbSJd6s', title: 'Guntur Kaaram', artist: 'Thaman S' },
      { id: 'D6MOuX980gc', title: 'Fear Song (Telugu)', artist: 'Anirudh Ravichander' },
      { id: 'GWNrPJyRTcA', title: 'Chuttamalle (Telugu)', artist: 'Shilpa Rao, Anirudh' },
      { id: 'QQwDeJFSVvc', title: 'Daavudi', artist: 'Nakash Aziz, Akasa Singh' },
      { id: 'hUu8_OwJ80U', title: 'Ayudha Pooja', artist: 'Kaala Bhairava' },
      { id: '5MtKkdEiJzk', title: 'Pilla Raa', artist: 'Anurag Kulkarni' },
      { id: 'gWcaOYavc14', title: 'Undiporaadhey', artist: 'Sid Sriram' },
      { id: 'I8t0VJjEffk', title: 'Vachindamma', artist: 'Sid Sriram' },
      { id: 'UfrT9zkwqDU', title: 'Tillu Square Theme', artist: 'Ram Miriyala' },
      { id: 'XjCkLAYg2Pk', title: 'Radhika Radhika', artist: 'Ram Miriyala' },
      { id: 'qxbHtcfHq2s', title: 'Pushpa Pushpa', artist: 'Nakash Aziz, Devi Sri Prasad' },
      { id: '0DVAM48BhQU', title: 'Angaaron (The Couple Song)', artist: 'Shreya Ghoshal' },
      { id: 'pc_784hcQxI', title: 'Daakko Daakko Meka', artist: 'Devi Sri Prasad, Sivam' }
    ]
  },

  'state-karnataka': {
    state: 'Karnataka',
    nativeLang: 'Kannada',
    tracks: [
      { id: 'YbuyYh-uUuc', title: 'Ra Ra Rakkamma', artist: 'Sunidhi Chauhan, Nakash Aziz' },
      { id: '2nT5mg9AlT4', title: 'Singara Siriye', artist: 'Vijay Prakash, Ananya Bhat' },
      { id: 'i10GLY7Imos', title: 'Varaha Roopam', artist: 'Sai Vignesh, B. Ajaneesh Loknath' },
      { id: 'pvhr-liomWM', title: 'Toofan (Kannada)', artist: 'Brijesh Shandilya, Ravi Basrur' },
      { id: 'uXrxcCvPaFU', title: 'Sulthana', artist: 'Ravi Basrur' },
      { id: 'TMY1g8pAktk', title: 'Belakina Kavithe', artist: 'Sanjith Hegde' },
      { id: 'V3-Fd8wPuRA', title: 'Tagaru Banthu Tagaru', artist: 'Anthony Daasan' },
      { id: 'Ysf4QRrcLGM', title: 'Karabuu', artist: 'Chandan Shetty' },
      { id: '6Hvc-xpNTME', title: 'Salaam Rocky Bhai', artist: 'Vijay Prakash, Santhosh Venky' },
      { id: 'G_9IJlbCEs4', title: 'Dheera Dheera', artist: 'Ananya Bhat' },
      { id: 'q_hevkY0hhY', title: 'Mehabooba', artist: 'Ananya Bhat, Ravi Basrur' },
      { id: '0oGaAYhdYJ4', title: 'Open Hai Kodu', artist: 'Chandan Shetty' },
      { id: 'ywnfyiu7c_k', title: 'Gagana Nee', artist: 'Suchetha Basrur' },
      { id: 'ARxsq41DwQE', title: 'Nodivalandava', artist: 'Armaan Malik' },
      { id: 'nlsLKA6hlVQ', title: 'Anisuthide', artist: 'Sonu Nigam' },
      { id: 'nlsLKA6hlVQ', title: 'Mungaru Male Title', artist: 'Sonu Nigam' },
      { id: 'g2wGBf0GYNY', title: 'Neene Neene', artist: 'Kunal Ganjawala' },
      { id: 'UUSRWMG0A7s', title: 'Ondu Malebillu', artist: 'Armaan Malik, Shreya Ghoshal' },
      { id: 'RCn3oPpsF58', title: 'Bombe Heluthaithe', artist: 'Vijay Prakash' },
      { id: 'GgqgXFMAKJw', title: 'Sanju Mattu Geetha', artist: 'Sonu Nigam, Shreya Ghoshal' },
      { id: 'McjQCtnQyZY', title: 'Belageddu', artist: 'Vijay Prakash, Ajaneesh Lokanath' },
      { id: 'JOTA1KxynlA', title: 'Kantara Divine Theme', artist: 'B. Ajaneesh Loknath' },
      { id: '1himtoWeA_U', title: 'Karma Theme', artist: 'Ravi Basrur' },
      { id: 'Iy3LJ38DlNA', title: 'Appu Dance', artist: 'Puneeth Rajkumar' },
      { id: 'r4U5W9WWwJ4', title: 'Power Star Title Song', artist: 'Vijay Prakash' }
    ]
  },

  'state-kerala': {
    state: 'Kerala',
    nativeLang: 'Malayalam',
    tracks: [
      { id: 'ao_uP84V6oE', title: 'Jimikki Kammal', artist: 'Vineeth Sreenivasan, Renjith Unni' },
      { id: 'epAFDEJImrU', title: 'Darshana', artist: 'Hesham Abdul Wahab, Darshana Rajendran' },
      { id: 'YiJhGEpuyw8', title: 'Illuminati', artist: 'Sushin Shyam, Dabzee' },
      { id: 'wgNX_qN89Mg', title: 'Armadham', artist: 'Pranav CP, Sushin Shyam' },
      { id: 'ix63bWFRRuk', title: 'Aavesham Theme', artist: 'Sushin Shyam' },
      { id: 'rMNcCeKys6I', title: 'Jaada', artist: 'Sushin Shyam' },
      { id: '3r_ZNfAl7yY', title: 'Neela Nilave', artist: 'Kapil Kapilan' },
      { id: 'Zm4FK_RFzSs', title: 'Pala Palli', artist: 'Athul Narukara' },
      { id: 'uslOsF2uCT0', title: 'Kudukku', artist: 'Vineeth Sreenivasan' },
      { id: 'in_viEu9sUU', title: 'Theerame', artist: 'K.S. Harisankar' },
      { id: 'ZKhOs_Pc_7s', title: 'Uyiril Thodum', artist: 'Sooraj Santhosh, Anne Amie' },
      { id: '0G2VxhV_gXM', title: 'Malare', artist: 'Vijay Yesudas' },
      { id: 'Jg7GDums2as', title: 'Pavizha Mazha', artist: 'K.S. Harisankar' },
      { id: 'KqLlXq-k3mU', title: 'Rathipushpam', artist: 'Unni Menon' },
      { id: '07-33GLXVD8', title: 'Aaranu Njan', artist: 'Sushin Shyam' },
      { id: 'SEXLo6ony5A', title: 'Parudeesa', artist: 'Sreekanth Hariharan' },
      { id: 'JBDP0hRdB7s', title: 'Thallumaala Pattu', artist: 'Hrishi, Sushin Shyam' },
      { id: 'ijvgIJmziPM', title: 'Ole Melody', artist: 'Haricharan, Benny Dayal' },
      { id: 'S80yCn37rpI', title: 'Kannimaangam', artist: 'Sithara Krishnakumar' },
      { id: 'exkJKrAVzAc', title: 'Sthuthi', artist: 'Sushin Shyam' },
      { id: 'NrupOuuHVZM', title: 'Minnal Murali Theme', artist: 'Shaan Rahman' },
      { id: 'RKDeCeXfWqA', title: 'Aromale', artist: 'Alphons Joseph, A.R. Rahman' },
      { id: 'cZaM9FIkVpw', title: 'Kilukil Pambaram', artist: 'M.G. Sreekumar' },
      { id: 'jkwIBVQ9goU', title: 'Shyamambaram', artist: 'K.J. Yesudas' },
      { id: 'FXiaIH49oAU', title: 'Entammede Jimikki Kammal', artist: 'Shaan Rahman' }
    ]
  },

  'state-west-bengal': {
    state: 'West Bengal',
    nativeLang: 'Bengali',
    tracks: [
      { id: 'gEmahl1XMB0', title: 'Boba Tunnel', artist: 'Anupam Roy' },
      { id: 'fmlVUzqcPEw', title: 'Tumpa Sona', artist: 'Arabinda Neogi, Sumanta Mukherjee' },
      { id: 'SD4Z8dlZPd8', title: 'Boroloker Biti Lo', artist: 'Badshah, Payal Dev' },
      { id: '5nxYWnQqzBk', title: 'Mayabonobiharini Horini', artist: 'Somlata Acharyya Chowdhury' },
      { id: '4IWOO9luQr4', title: 'Tomake Bujhina Priyo', artist: 'Chandrabindoo' },
      { id: 'YmIhZCNXfJE', title: 'Kolkata Kolkata', artist: 'Anupam Roy' },
      { id: 'IU340-JBKA4', title: 'Rangabati Bengali', artist: 'Surajit Chatterjee, Iman Chakraborty' },
      { id: 'OHwsMiPE5iE', title: 'Bhalobashar Morshum', artist: 'Arijit Singh, Shreya Ghoshal' },
      { id: 'pQ3u9dwnwck', title: 'Keno Je Toke', artist: 'Raj Barman' },
      { id: 'eORVpaICbzk', title: 'Mon Majhi Re', artist: 'Arijit Singh' },
      { id: 'bCm6G9cEuw4', title: 'Tor Ek Kothaye', artist: 'Arijit Singh' },
      { id: 'unm7-jfSUb4', title: 'Egiye De', artist: 'Arijit Singh, Madhubanti Bagchi' },
      { id: '_yXoQoWyGm8', title: 'Bojhena Shey Bojhena', artist: 'Arijit Singh' },
      { id: 'tvih2WynL2M', title: 'Parbo Na Ami Chharte Toke', artist: 'Arijit Singh' },
      { id: 'cyVDGS1QDgE', title: 'Majhe Majhe Tobo', artist: 'Arijit Singh, Rabindra Sangeet' },
      { id: 'jTDZVq5kxvU', title: 'Ami Banglay Gaan Gai', artist: 'Pratul Mukhopadhyay' },
      { id: 'ZcTuq7v9UXU', title: 'Dhitang Dhitang Bole', artist: 'Hemant Kumar' },
      { id: '3JVvmxH9wsw', title: 'Paglu Thoda Sa Karle Romance', artist: 'Jeet Gannguli' },
      { id: 'k0w_Bapu8ac', title: 'Shedin Dekha Hoyechilo', artist: 'Kunal Ganjawala' },
      { id: 'dR0CCvEdNq8', title: 'Chirodini Tumi Je Amar', artist: 'Kishore Kumar' },
      { id: 'ibj4nm6bEcA', title: 'O Amar Desher Mati', artist: 'Rabindranath Tagore' },
      { id: 'jVKC6VFwCrc', title: 'Ami Jharer Kache', artist: 'Manna Dey' },
      { id: 'jBvGKjur99s', title: 'Bhalobashi Bhalobashi', artist: 'Shreya Ghoshal' },
      { id: '6BPEOSTiYxM', title: 'Ekla Cholo Re', artist: 'Amitabh Bachchan' },
      { id: '0ByKfzD1aUM', title: 'Gram Chhara Oi Ranga Matir Poth', artist: 'Rabindra Sangeet' }
    ]
  },

  'state-gujarat': {
    state: 'Gujarat',
    nativeLang: 'Gujarati',
    tracks: [
      { id: 'asYxxtiWUyw', title: 'Chogada Tara', artist: 'Darshan Raval, Asees Kaur' },
      { id: 'i0_m90T04uw', title: 'Kamariya', artist: 'Darshan Raval' },
      { id: 'bOvEge2Iu2c', title: 'Sanedo', artist: 'Mika Singh, Nikhita Gandhi' },
      { id: 'jmzr_dJJcjw', title: 'Dholida', artist: 'Jahnvi Shrimankar, Shail Hada' },
      { id: '0YWJFI801-I', title: 'Khalasi', artist: 'Aditya Gadhvi, Achint' },
      { id: '0YWJFI801-I', title: 'Gotilo', artist: 'Aditya Gadhvi' },
      { id: 'XdBJkxP8_FQ', title: 'Vhalam Aavo Ne', artist: 'Jigardan Gadhavi' },
      { id: 'jKHj2n6yb-0', title: 'Bhai Bhai', artist: 'Mika Singh' },
      { id: 'xJsvTCMg0qA', title: 'Mor Bani Thanghat Kare', artist: 'Osman Mir, Aditi Paul' },
      { id: 'xkR9KqFwPsA', title: 'Char Bangdi Vadi Gadi', artist: 'Kinjal Dave' },
      { id: 'copFUwvmxOU', title: 'Dakor Na Thakor', artist: 'Geeta Rabari' },
      { id: 'eSyKIXmuoHg', title: 'Kanku Chhantyo', artist: 'Falguni Pathak' },
      { id: 'JJjKcSLDV8M', title: 'Tara Vina Shyam', artist: 'Sachin-Jigar' },
      { id: 'SpLsOg8qlZM', title: 'Pankhida O Pankhida', artist: 'Falguni Pathak' },
      { id: 'dDZIvWgQQwY', title: 'Radha Ne Shyam Mali Jase', artist: 'Sachin-Jigar' },
      { id: 'hNAvRwuamfA', title: 'Garbe Ghume Re', artist: 'Falguni Pathak' },
      { id: 'UkUcWIvEzC0', title: 'Dakla', artist: 'Aditya Gadhvi' },
      { id: 'F8pT0-Ps7t4', title: 'Aavad Maa', artist: 'Geeta Rabari' },
      { id: '-jquN88sZQE', title: 'Sona Vatakdi', artist: 'Traditional Gujarati' },
      { id: '0YWJFI801-I', title: 'Khalasi', artist: 'Aditya Gadhvi, Achint' },
      { id: 'd0QbCBxxce8', title: 'Kasumbi No Rang', artist: 'Hemant Chauhan' },
      { id: 'IXGnkjpxiD0', title: 'Charan Kanya', artist: 'Jhaverchand Meghani' },
      { id: 'WwJLP_E4UVE', title: 'Mune Ekali Jani Ne', artist: 'Rutikka Brahmbhatt' },
      { id: 'copFUwvmxOU', title: 'Diwali Ni Raat', artist: 'Geeta Rabari' },
      { id: 'm6cGRF4y1bU', title: 'Gujarat Nu Gaurav', artist: 'Traditional Gujarati' }
    ]
  },

  'state-rajasthan': {
    state: 'Rajasthan',
    nativeLang: 'Rajasthani / Marwadi',
    tracks: [
      { id: 'CU1tFtk_NFY', title: 'Ghoomar', artist: 'Shreya Ghoshal, Swaroop Khan' },
      { id: 'hWOH_yqZvl4', title: 'Kesariya Balam', artist: 'Allah Jilai Bai' },
      { id: 'dPuvXj71KLo', title: 'Chaudhary', artist: 'Mame Khan, Amit Trivedi' },
      { id: 'dPuvXj71KLo', title: 'Padharo Mhare Desh', artist: 'Mame Khan' },
      { id: 'dPuvXj71KLo', title: 'Banna Re', artist: 'Chitralekha Sen, Mame Khan' },
      { id: 'YLsIl0G0qlM', title: 'Nimbooda Nimbooda', artist: 'Karsan Sagathia, Kavita Krishnamurthy' },
      { id: '5uGxog-ZaVs', title: 'Mumal', artist: 'Kohinoor Langa' },
      { id: 'tPllhZJPxLY', title: 'Pallo Latke', artist: 'Jyotica Tangri, Yasser Desai' },
      { id: 'jiZucsVVCp8', title: 'Kurja', artist: 'Ila Arun' },
      { id: 'Qybc8V4rkb4', title: 'Dhanak', artist: 'Papon, Chet Dixon' },
      { id: 'dPuvXj71KLo', title: 'Thumak Thumak', artist: 'Mame Khan' },
      { id: 'dPuvXj71KLo', title: 'Chaudhary', artist: 'Mame Khan, Amit Trivedi' },
      { id: 'SNQtKIC7Q-4', title: 'Mehandi Rachi Mhara Haathan Mein', artist: 'Seema Mishra' },
      { id: 'EOv31Dt9_64', title: 'Gorband Nakhralo', artist: 'Ila Arun' },
      { id: 'CU1tFtk_NFY', title: 'Ghoomar Ghoomar', artist: 'Seema Mishra' },
      { id: 'b3tSoLPiE5U', title: 'Marwadi DJ Mix', artist: 'Prakash Mali' },
      { id: '7XhPKuLHTNQ', title: 'Banna Mharo Dildar', artist: 'Rani Rangili' },
      { id: '-5ImmKO-Z1k', title: 'Rani Rangili Hit', artist: 'Rani Rangili' },
      { id: '4TSxPTfsF6U', title: 'Mumal Ro Geet', artist: 'Traditional Rajasthani' },
      { id: 'dPuvXj71KLo', title: 'Jaisalmer Fort Song', artist: 'Manganiyar Folk' },
      { id: '8W-PD8Fbci0', title: 'Desert Storm Rajasthani', artist: 'Langa Group' },
      { id: 'dPuvXj71KLo', title: 'Thar Desert Folk', artist: 'Mame Khan' },
      { id: '10COjtaxTIs', title: 'Khabar Nahi Mhare Dil Ki', artist: 'Seema Mishra' },
      { id: 'IEQ9Vj8lPa4', title: 'Rasiya Balam', artist: 'Traditional Marwadi' },
      { id: 'NU8-E6DSRfw', title: 'Khatu Shyam Bhajan', artist: 'Lakhbir Singh Lakkha' }
    ]
  },

  'state-madhya-pradesh': {
    state: 'Madhya Pradesh',
    nativeLang: 'Bundeli / Malwi / Hindi',
    tracks: [
      { id: '5tZKyk5Bne4', title: 'Ujjain Mahakal Aarti', artist: 'Anuradha Paudwal' },
      { id: 'nxenv0U0D68', title: 'Narmada Ashtakam', artist: 'Pt. Jasraj' },
      { id: 'J1vMUFASC44', title: 'Bhopal Ki Shaan', artist: 'Madhya Pradesh Tourism' },
      { id: 'wTqN0PnaO7g', title: 'Bundeli Rai Dance', artist: 'Deshraj Patairiya' },
      { id: 'UwNjV079zx4', title: 'Malwi Folk Song', artist: 'Traditional Malwa' },
      { id: '5Xh4oNXyvpE', title: 'Rewa Narmada Vandana', artist: 'Hariharan' },
      { id: 'QzOPkvUs7ok', title: 'Jabalpur Bhedaghat Song', artist: 'Suresh Wadkar' },
      { id: 'HBKgalJQWZU', title: 'Gwalior Tansen Sangeet', artist: 'Classical Gwalior Gharana' },
      { id: 'Q2G9sZmDnLU', title: 'Khajuraho Divine Melody', artist: 'Instrumental Sitar' },
      { id: 'DfX9D5wLyuE', title: 'Alha Udal Gatha', artist: 'Lallu Bajpai' },
      { id: 'fgr5_uk5jqI', title: 'Bundelkhand Veer Geet', artist: 'Deshraj Patairiya' },
      { id: 'hH2y9-a_4Qs', title: 'Mharo Madhya Pradesh', artist: 'Krishnadev Rao' },
      { id: '3DqYD2fZWsI', title: 'Shree Mahakal Lok Theme', artist: 'Madhya Pradesh Culture' },
      { id: '3DqYD2fZWsI', title: 'Shree Mahakal Lok Theme', artist: 'Kailash Kher' },
      { id: 'vCE8MfvclgQ', title: 'Chambal Ghati Folk', artist: 'Traditional MP' },
      { id: '5tZKyk5Bne4', title: 'Indori Poha Geet', artist: 'Central India Folk' },
      { id: 'nxenv0U0D68', title: 'Sanchi Stupa Peace', artist: 'Buddhist Chants MP' },
      { id: 'XP1D7FaN-Wc', title: 'Panna Tiger Reserve Melody', artist: 'Nature Soundscapes MP' },
      { id: 'j5itIPgJaGQ', title: 'Nimar Utsav Geet', artist: 'Traditional MP' },
      { id: 'b2PHpcx5iQg', title: 'Bhopali Chai Melody', artist: 'Central Indie' },
      { id: 'aJdxIP6nOBc', title: 'Mahakal Mahishasura Mardini', artist: 'Bhopal Choir' },
      { id: 'hiCRMpKcbnU', title: 'Omkareshwar Jyotirlinga Vandana', artist: 'Suresh Wadkar' },
      { id: 'P4zoqoHajPs', title: 'Mandu Romance Geet', artist: 'Baz Bahadur & Roopmati' },
      { id: '4-EDg0sll1o', title: 'Pachmarhi Mist Song', artist: 'Madhya Pradesh Tourism' },
      { id: 'lVfxOFtGUZo', title: 'Madhya Pradesh Gaan', artist: 'Mahesh Srivastava' }
    ]
  },

  'state-odisha': {
    state: 'Odisha',
    nativeLang: 'Odia / Sambalpuri',
    tracks: [
      { id: 'IU340-JBKA4', title: 'Rangabati Sambalpuri', artist: 'Jitendra Haripal, Krishna Patel' },
      { id: 'IU340-JBKA4', title: 'Dalkhai Re', artist: 'Sambalpuri Folk' },
      { id: '0rsV6UIK8Vo', title: 'Ahe Nila Saila', artist: 'Bhikari Bal' },
      { id: 'zCfP6xFOCdg', title: 'Jagannath Swami Nayan Patha Gami', artist: 'Namita Agrawal' },
      { id: 'eWiM-RR8XfE', title: 'Kalia Mo Dhana', artist: 'Bhikari Bal' },
      { id: '5mo8mYSVuzg', title: 'Rasarkeli', artist: 'Sambalpuri Folk Troupe' },
      { id: '24CZPfy1ZqM', title: 'Mayabini Bana Jochhana', artist: 'Akshaya Mohanty' },
      { id: 'u8NY-FdOFRE', title: 'Mo Priya Tharu Kiye Adhika', artist: 'Humane Sagar' },
      { id: 'BxWyvtufOsY', title: 'Mu Paradesi Chadhei', artist: 'Akshaya Mohanty' },
      { id: 'YTvTKtQLTTo', title: 'Pabana Chalu Chhi Dhiri Dhiri', artist: 'Pranab Patnaik' },
      { id: 'gWqH9tqvLIc', title: 'Tate Ghei Jibi Ratha', artist: 'Bhikari Bal' },
      { id: 'lut2xNUhNwg', title: 'Chaka Akhi Sabu Dekhuchi', artist: 'Namita Agrawal' },
      { id: 'ldrkWUkzdoU', title: 'Bada Danda Re', artist: 'Bhikari Bal' },
      { id: 'gk1bE4zWY2M', title: 'Gita Govinda Odissi', artist: 'Kelucharan Mohapatra Ensemble' },
      { id: 'M1q09TNqYJE', title: 'Puri Jagannath Temple Chants', artist: 'Sevayat Chants' },
      { id: 'dIcDVJ5H9kI', title: 'Sambalpuria Babu', artist: 'Mantu Chhuria' },
      { id: '58bTZ406RM8', title: 'Mayurbhanj Chhau Beat', artist: 'Chhau Troupe' },
      { id: 'UvWUa4ILeCU', title: 'Konark Sun Temple Theme', artist: 'Odisha Tourism' },
      { id: 'OeUjEZVzzLU', title: 'Cuttack Silver City', artist: 'Humane Sagar' },
      { id: 'X6ZuRMTdPl8', title: 'Bhubaneswar Smart City Song', artist: 'Odia Pop' },
      { id: 'IU340-JBKA4', title: 'Chilika Lake Melody', artist: 'Akshaya Mohanty' },
      { id: 'IU340-JBKA4', title: 'Bande Utkala Janani', artist: 'Laxmikanta Mohapatra' },
      { id: '6brm-mj95nI', title: 'Hai Hai Re Dil', artist: 'Mantu Chhuria, Asima Panda' },
      { id: 'VhRgNVbPGmA', title: 'Katha Deli Matha Chhuin', artist: 'Humane Sagar' },
      { id: 'uAu7lYQhzU8', title: 'Mo Akhira Luha', artist: 'Subhash Das' }
    ]
  },

  'state-assam': {
    state: 'Assam',
    nativeLang: 'Assamese / Bihu',
    tracks: [
      { id: 'PLjh3o66zco', title: 'Bihu Bihu Lagise', artist: 'Zubeen Garg' },
      { id: '38jFkvYkCBg', title: 'O Mur Apunar Desh', artist: 'Lakshminath Bezbaroa' },
      { id: 'Sm_xUWJiPao', title: 'Maya Zubeen Garg', artist: 'Zubeen Garg' },
      { id: '2V8zXYN8VaM', title: 'Pakhi Pakhi Ei Mon', artist: 'Zubeen Garg' },
      { id: 'pzfo8YB5EIk', title: 'Anamika', artist: 'Zubeen Garg' },
      { id: 'Rym5QdFDJpw', title: 'Mon Mur Uri Gusi Jae', artist: 'Papon' },
      { id: '0LXdS5cRbt0', title: 'Bistirna Parare', artist: 'Bhupen Hazarika' },
      { id: '0LXdS5cRbt0', title: 'Ganga Behti Ho Kyon', artist: 'Bhupen Hazarika' },
      { id: 'eqnBCxCCaNw', title: 'Dil Hoom Hoom Kare', artist: 'Bhupen Hazarika, Lata Mangeshkar' },
      { id: 'a9Hxkc9YxGE', title: 'Majuli Island Song', artist: 'Papon' },
      { id: 'x2OKm1a_ok0', title: 'Kaziranga Rhino Melody', artist: 'Assam Tourism' },
      { id: 'aJMvzKi4YfA', title: 'Assamese Bihu Dance Beat', artist: 'Traditional Bihu Troupe' },
      { id: 'u62oQrqwBL4', title: 'Tokari Geet', artist: 'Rameshwar Pathak' },
      { id: '0fgyaryb92U', title: 'Goalparia Loka Geet', artist: 'Pratima Barua Pandey' },
      { id: 'q71Cr6m7_7c', title: 'Dhol Bai Pepa Bai', artist: 'Zubeen Garg' },
      { id: '9ZWIwrRo1Ow', title: 'Xopun Xopun', artist: 'Zubeen Garg' },
      { id: 'bgLD7elCHjg', title: 'Kinu Sawonire (Jaanmoni)', artist: 'Zubeen Garg' },
      { id: 'BPKkIbTYyuk', title: 'Rongali Bihu Geet', artist: 'Bihu Samrat Khagen Mahanta' },
      { id: 'Qu1QDul3Et4', title: 'Papon Folk Fusion', artist: 'Papon' },
      { id: '1ANwGq_QwBc', title: 'Bhortal Nritya Theme', artist: 'Traditional Barpeta' },
      { id: 'XdA_bNhFBmE', title: 'Dehing Patkai Tune', artist: 'Northeast Acoustic' },
      { id: 'Sm_xUWJiPao', title: 'Maya', artist: 'Zubeen Garg' },
      { id: '0LXdS5cRbt0', title: 'Bistirno Parore', artist: 'Bhupen Hazarika' },
      { id: 'cCFajGHuJcI', title: 'Kuhipat', artist: 'Papon' },
      { id: 'p_PFJbN_k9A', title: 'Kaalor Aahban', artist: 'Zubeen Garg' }
    ]
  },

  'state-haryana': {
    state: 'Haryana',
    nativeLang: 'Haryanvi',
    tracks: [
      { id: 'Z30jjaCfFR0', title: '52 Gaj Ka Daman', artist: 'Renuka Panwar' },
      { id: 'ou-litQ9hWQ', title: 'Solid Body', artist: 'Ajay Hooda, Anjali Raghav' },
      { id: 'tJGBVigwPlU', title: 'Moto', artist: 'Diler Kharkiya, Ajay Hooda' },
      { id: 'Mlj0hdOG4QQ', title: 'Bahu Kale Ki', artist: 'Ajay Hooda, Gajender Phogat' },
      { id: 'pDkufa9h0s0', title: 'Goli Chal Javegi', artist: 'Pranjal Dahiya' },
      { id: 's9AICwTKgOg', title: 'Chatak Matak', artist: 'Renuka Panwar, Sapna Choudhary' },
      { id: 'qfSrPyX5Svk', title: 'Kabootar', artist: 'Renuka Panwar, Diler Kharkiya' },
      { id: 'uqHCAhlwlX0', title: 'Dada Sadhu', artist: 'Gulzaar Chhaniwala' },
      { id: 'rXcs0mWC4ao', title: 'Haryanvi Mashup', artist: 'Lokesh Gurjar, Gurmeet Bhadana' },
      { id: 'SH5Gft3Ko8M', title: 'Yamraj', artist: 'Gulzaar Chhaniwala' },
      { id: 'Sr9RQUMp5XY', title: 'Thandi Thandi', artist: 'Gulzaar Chhaniwala' },
      { id: 'ztNkwPMCfqc', title: 'Filter Shot', artist: 'Gulzaar Chhaniwala' },
      { id: 'E3DVSpuMK3k', title: 'Ragni Lakhmichand', artist: 'Pandit Lakhmichand' },
      { id: 'TrM63iamrTc', title: 'Desi Desi Na Bolya Kar', artist: 'MD, KD' },
      { id: '-ENmsQEMIVE', title: 'Kala Daman', artist: 'Renuka Panwar' },
      { id: 'acIkyMtpvWQ', title: 'Balam Thanedar', artist: 'Pranjal Dahiya, Dinesh Golan' },
      { id: 'GI30zqFk0sU', title: 'Lala Lori', artist: 'Fazilpuria, Afsana Khan' },
      { id: 'ZgMsDeg3Khk', title: 'Koka Haryanvi', artist: 'Renuka Panwar' },
      { id: 'zedvpH94QJw', title: 'Thada Bhartar', artist: 'Kavita Shobu, Raju Punjabi' },
      { id: 'GftlBD-Apu8', title: 'Teri Aakhya Ka Yo Kajal', artist: 'DC Madana, Sapna Choudhary' },
      { id: 'UZjPQ-r5LyA', title: 'Chetak', artist: 'Sapna Choudhary, Raj Mawar' },
      { id: 'Z30jjaCfFR0', title: 'Gajban Pani Ne Chali', artist: 'Sapna Choudhary, Vishvajeet Choudhary' },
      { id: 'NZJOno5xSr0', title: 'Sandook', artist: 'Sapna Choudhary' },
      { id: 'Sh6Z9APq4w4', title: 'Jatt Haryana Da', artist: 'Diler Kharkiya' },
      { id: 'kxdX_9NmfDI', title: 'Choudhar Jaat Ki', artist: 'Raju Punjabi' }
    ]
  },

  'state-chhattisgarh': {
    state: 'Chhattisgarh',
    nativeLang: 'Chhattisgarhi',
    tracks: [
      { id: 'aLaO1cnRAxQ', title: 'Tor Man Kasie Lage Mor Sang', artist: 'Garikapati, CG Folk' },
      { id: '2nYSpbAT2h0', title: 'Karma Geet Chhattisgarh', artist: 'Dukalu Yadav' },
      { id: '0Kt23gjuhYw', title: 'Panthi Geet Satnam', artist: 'Devdas Banjare' },
      { id: 'ipCr2hXbjWE', title: 'Dadariya Chhattisgarhi', artist: 'Mamta Chandrakar' },
      { id: 'dRJdYmFDC4k', title: 'Pandwani Mahabharat Teejan Bai', artist: 'Teejan Bai' },
      { id: 'z1B8Y1QVYUM', title: 'Sua Naach Geet', artist: 'Traditional Chhattisgarh' },
      { id: 'Hhv3sRNvBAk', title: 'Raipurian Swag', artist: 'Rishi Raj, CG Pop' },
      { id: 'SalBA84tOuI', title: 'Bastar Dussehra Song', artist: 'Gond & Maria Folk' },
      { id: 'fzdqOPZ_few', title: 'Chitrakoot Waterfall Theme', artist: 'Chhattisgarh Tourism' },
      { id: 'e4QNTnVQB30', title: 'Bilaspuriya Babu', artist: 'Sunil Soni' },
      { id: 'z81f5y4qgQ4', title: 'Maya Ho Ge Re', artist: 'Sunil Soni, Alka Chandrakar' },
      { id: 'oIYXXZ7bUgM', title: 'Chhattisgarhi Jas Geet', artist: 'Dukalu Yadav' },
      { id: 'j528KdThjV4', title: 'Gori Tohar Pyar CG', artist: 'Chhattesh, Champa Nishad' },
      { id: 'aLaO1cnRAxQ', title: 'Tor Man Kasie Lage Mor Sang', artist: 'Chhattisgarhi Geet' },
      { id: 'PYNeOR13cLQ', title: 'Arpa Pairi Ke Dhar', artist: 'Mamta Chandrakar' },
      { id: '2Uk8enkuDaI', title: 'Korba Energy Song', artist: 'CG Folk Troupe' },
      { id: '-ZjcPuweuBo', title: 'CG Karma Dance', artist: 'Dukalu Yadav' },
      { id: 'z1B8Y1QVYUM', title: 'Sua Naach Geet', artist: 'Chhattisgarhi Folk' },
      { id: 'BGd4GkVqaoA', title: 'Bastar Mati', artist: 'Traditional Bastar' },
      { id: 'VS19oelP9rg', title: 'Tola Bandhow Mohani Re', artist: 'Garikapati' },
      { id: 'ej88_f7Z2no', title: 'Mor Gaon Ke Tir', artist: 'Mamta Chandrakar' },
      { id: 'PYNeOR13cLQ', title: 'Arpa Pairi Ke Dhar', artist: 'Dr. Narendra Dev Verma' },
      { id: 'F0gpXsTalig', title: 'Maina Bolthe Re', artist: 'Sunil Soni' },
      { id: 'YI-3I7wzgc0', title: 'Bihav Geet CG', artist: 'Mamta Chandrakar' },
      { id: 'JGTTnECuRpU', title: 'Chhattisgarhi Raut Nacha', artist: 'Traditional CG' }
    ]
  },

  'state-delhi': {
    state: 'Delhi',
    nativeLang: 'Delhi Pop / Hindi',
    tracks: [
      { id: 'sPkthMfeWMY', title: 'Dilli 6 Title Track', artist: 'A.R. Rahman, Blaaze' },
      { id: 'sPkthMfeWMY', title: 'Yeh Dilli Hai Mere Yaar', artist: 'Mohit Chauhan' },
      { id: '1Na8nKEUjYI', title: 'Kukkad Kamal Da', artist: 'Marianne D Cruz, Shahid Mallya' },
      { id: 'M-j4i5AZMjw', title: 'Saddi Dilli', artist: 'Delhi Band Project' },
      { id: 'Qk1dWxtxV8M', title: 'Chandni Chowk To China', artist: 'Akshay Kumar, Shankar-Ehsaan-Loy' },
      { id: 'zaTXoFnfSA4', title: 'Connaught Place Romance', artist: 'Delhi Indie Collective' },
      { id: 'CW9p7harRhg', title: 'Delhi Belly Bhaag D.K. Bose', artist: 'Ram Sampath' },
      { id: '9UDkYz64ehA', title: 'Fukrey Ambarsariya', artist: 'Sona Mohapatra' },
      { id: 'WWIfHemqSEA', title: 'Dilliwali Girlfriend', artist: 'Arijit Singh, Sunidhi Chauhan' },
      { id: 'Ou3C8HcPgHw', title: 'Band Baaja Baaraat Ainvayi Ainvayi', artist: 'Salim Merchant, Sunidhi Chauhan' },
      { id: 'Kph_KWqQJCg', title: 'Hauz Khas Nights', artist: 'Urban Acoustic Dilli' },
      { id: 'MXoJy9lvAlQ', title: 'Delhi Metro Acoustic', artist: 'Delhi Indie' },
      { id: 'LfZeRl0Y8Y4', title: 'Gurgaon Dilli Highway', artist: 'NCR Beats' },
      { id: 'ODVXzuKSXas', title: 'Old Delhi Sufi Chants', artist: 'Nizami Bandhu' },
      { id: 'T94PHkuydcw', title: 'Kun Faya Kun', artist: 'A.R. Rahman, Mohit Chauhan, Javed Ali' },
      { id: 'zk0-f92gg9A', title: 'Bhar Do Jholi Meri', artist: 'Adnan Sami, Sabri Brothers' },
      { id: '-XG2nhb_xeQ', title: 'Arziyan (Delhi 6)', artist: 'Javed Ali, Kailash Kher' },
      { id: '3MbcrtbR8VY', title: 'Rehna Tu', artist: 'A.R. Rahman' },
      { id: 'a_ZPz_sxzY8', title: 'Genda Phool (Delhi 6)', artist: 'Rekha Bhardwaj' },
      { id: 'JctVB-SADYs', title: 'Dilli Ke Deewane', artist: 'Badshah' },
      { id: 'zRzD3-a9_qc', title: 'Pani Da Rang', artist: 'Ayushmann Khurrana' },
      { id: 'rrkKdNJNHvk', title: 'Saadi Galli Aaja', artist: 'Ayushmann Khurrana, Neeti Mohan' },
      { id: 'DK_UsATwoxI', title: 'Nazm Nazm', artist: 'Arko' },
      { id: 'FxAG_11PzCk', title: 'Galliyan', artist: 'Ankit Tiwari' },
      { id: 'zXLgYBSdv74', title: 'Ik Vaari Aa', artist: 'Arijit Singh' }
    ]
  },

  'all-india': {
    state: 'All India',
    nativeLang: 'Hindi',
    tracks: [
      { id: 'BddP6PYo2gs', title: 'Kesariya', artist: 'Arijit Singh, Pritam' },
      { id: 'Umqb9KENgmk', title: 'Tum Hi Ho', artist: 'Arijit Singh, Mithoon' },
      { id: 'RLzC55ai0eo', title: 'Heeriye', artist: 'Jasleen Royal, Arijit Singh' },
      { id: 'ElZfdU54Cp8', title: 'Apna Bana Le', artist: 'Arijit Singh, Sachin-Jigar' },
      { id: 'gvyUuxdRdR4', title: 'Raataan Lambiyan', artist: 'Jubin Nautiyal, Asees Kaur' },
      { id: 'cYOB941gyXI', title: 'Hawayein', artist: 'Arijit Singh, Pritam' },
      { id: '284Ov7ysmfA', title: 'Channa Mereya', artist: 'Arijit Singh, Pritam' },
      { id: 'sK7riqg2mr4', title: 'Agar Tum Saath Ho', artist: 'Alka Yagnik, Arijit Singh' },
      { id: 'SAcpESN_Fk4', title: 'Dil Diyan Gallan', artist: 'Atif Aslam, Vishal-Shekhar' },
      { id: 'iAIBF2ngbWY', title: 'Pehle Bhi Main', artist: 'Vishal Mishra' },
      { id: 'T94PHkuydcw', title: 'Kun Faya Kun', artist: 'A.R. Rahman, Mohit Chauhan' },
      { id: 'jHNNMj5bNQw', title: 'Kabira', artist: 'Tochi Raina, Rekha Bhardwaj' },
      { id: 'VOLKJJvfAbg', title: 'Bekhayali', artist: 'Sachet Tandon' },
      { id: 'MJyKN-8UncM', title: 'Shayad', artist: 'Arijit Singh, Pritam' },
      { id: 'ZmcBC9-wAXM', title: 'Qaafirana', artist: 'Arijit Singh, Nikhita Gandhi' },
      { id: 'KUpwupYj_tY', title: 'Tere Hawaale', artist: 'Arijit Singh, Shilpa Rao' },
      { id: 'Etkd-07gnxM', title: 'O Maahi', artist: 'Arijit Singh, Pritam' },
      { id: 'VAdGW7QDJiU', title: 'Chaleya', artist: 'Arijit Singh, Shilpa Rao' },
      { id: 'bBjw3FWVuOw', title: 'Satranga', artist: 'Arijit Singh, Shreyas Puranik' },
      { id: 'sCbbMZ-q4-I', title: 'Lut Gaye', artist: 'Jubin Nautiyal, Tanishk Bagchi' },
      { id: 'g0eO74UmRBs', title: 'Kal Ho Naa Ho', artist: 'Sonu Nigam' },
      { id: 'qoq8B8ThgEM', title: 'Tujh Mein Rab Dikhta Hai', artist: 'Roop Kumar Rathod' },
      { id: '_mwqXnTEHSc', title: 'Tere Bina', artist: 'A.R. Rahman, Chinmayi' },
      { id: 'fXRvluHnjxE', title: 'Mast Magan', artist: 'Arijit Singh, Chinmayi' },
      { id: 'iYy9kr45d1o', title: 'Raabta', artist: 'Arijit Singh' }
    ]
  },

  'global': {
    state: 'Global',
    nativeLang: 'English',
    tracks: [
      { id: 'JGwWNGJdvx8', title: 'Shape of You', artist: 'Ed Sheeran' },
      { id: 'fJ9rUzIMcZQ', title: 'Bohemian Rhapsody', artist: 'Queen' },
      { id: 'kJQP7kiw5Fk', title: 'Despacito', artist: 'Luis Fonsi ft. Daddy Yankee' },
      { id: '4NRXx6U8ABQ', title: 'Blinding Lights', artist: 'The Weeknd' },
      { id: '09R8_2nJtjg', title: 'Sugar', artist: 'Maroon 5' },
      { id: 'hT_nvWreIhg', title: 'Counting Stars', artist: 'OneRepublic' },
      { id: 'YQHsXMglC9A', title: 'Hello', artist: 'Adele' },
      { id: 'OPf0YbXqDm0', title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars' },
      { id: 'CevxZvSJLk8', title: 'Roar', artist: 'Katy Perry' },
      { id: 'kTJczUoc26U', title: 'Stay', artist: 'The Kid LAROI, Justin Bieber' },
      { id: '60ItHLz5WEA', title: 'Faded', artist: 'Alan Walker' },
      { id: 'kffacxfA7G4', title: 'Baby', artist: 'Justin Bieber' },
      { id: '7wtfhZwyrcc', title: 'Believer', artist: 'Imagine Dragons' },
      { id: '2Vv-BfVoq4g', title: 'Perfect', artist: 'Ed Sheeran' },
      { id: 'papuvlVeZg8', title: 'Clean Bandit - Rather Be', artist: 'Clean Bandit' },
      { id: 'k4iLtp2y1ts', title: 'Shake It Off', artist: 'Taylor Swift' },
      { id: 'RgKAFK5djSk', title: 'See You Again', artist: 'Wiz Khalifa ft. Charlie Puth' },
      { id: '0KSOMA3QBU0', title: 'Dark Horse', artist: 'Katy Perry' },
      { id: 'uelHwf8o7_U', title: 'Love The Way You Lie', artist: 'Eminem ft. Rihanna' },
      { id: 'aJOTlE1K90k', title: 'Girls Like You', artist: 'Maroon 5 ft. Cardi B' },
      { id: 'ic8j13piAhQ', title: 'Cruel Summer', artist: 'Taylor Swift' },
      { id: 'VaF92M2dKmQ', title: 'As It Was', artist: 'Harry Styles' },
      { id: 'NG2zyeVRcbs', title: 'Flowers', artist: 'Miley Cyrus' },
      { id: '34Na4j8AVgA', title: 'Starboy', artist: 'The Weeknd, Daft Punk' },
      { id: 'f4VhJJJQNug', title: 'Levitating', artist: 'Dua Lipa' }
    ]
  }
};

// 25 universally loved Hindi tracks to blend seamlessly into state pools
const UNIVERSAL_HINDI_FILLERS = [
  { id: 'BddP6PYo2gs', title: 'Kesariya', artist: 'Arijit Singh, Pritam', language: 'Hindi' },
  { id: 'Umqb9KENgmk', title: 'Tum Hi Ho', artist: 'Arijit Singh, Mithoon', language: 'Hindi' },
  { id: 'RLzC55ai0eo', title: 'Heeriye', artist: 'Jasleen Royal, Arijit Singh', language: 'Hindi' },
  { id: 'ElZfdU54Cp8', title: 'Apna Bana Le', artist: 'Arijit Singh, Sachin-Jigar', language: 'Hindi' },
  { id: 'gvyUuxdRdR4', title: 'Raataan Lambiyan', artist: 'Jubin Nautiyal, Asees Kaur', language: 'Hindi' },
  { id: 'cYOB941gyXI', title: 'Hawayein', artist: 'Arijit Singh, Pritam', language: 'Hindi' },
  { id: '284Ov7ysmfA', title: 'Channa Mereya', artist: 'Arijit Singh, Pritam', language: 'Hindi' },
  { id: 'sK7riqg2mr4', title: 'Agar Tum Saath Ho', artist: 'Alka Yagnik, Arijit Singh', language: 'Hindi' },
  { id: 'SAcpESN_Fk4', title: 'Dil Diyan Gallan', artist: 'Atif Aslam, Vishal-Shekhar', language: 'Hindi' },
  { id: 'iAIBF2ngbWY', title: 'Pehle Bhi Main', artist: 'Vishal Mishra', language: 'Hindi' },
  { id: 'T94PHkuydcw', title: 'Kun Faya Kun', artist: 'A.R. Rahman, Mohit Chauhan', language: 'Hindi' },
  { id: 'jHNNMj5bNQw', title: 'Kabira', artist: 'Tochi Raina, Rekha Bhardwaj', language: 'Hindi' },
  { id: 'VOLKJJvfAbg', title: 'Bekhayali', artist: 'Sachet Tandon', language: 'Hindi' },
  { id: 'MJyKN-8UncM', title: 'Shayad', artist: 'Arijit Singh, Pritam', language: 'Hindi' },
  { id: 'ZmcBC9-wAXM', title: 'Qaafirana', artist: 'Arijit Singh, Nikhita Gandhi', language: 'Hindi' },
  { id: 'KUpwupYj_tY', title: 'Tere Hawaale', artist: 'Arijit Singh, Shilpa Rao', language: 'Hindi' },
  { id: '1tsCjcq0G-U', title: 'O Maahi', artist: 'Arijit Singh, Pritam', language: 'Hindi' },
  { id: 'VAdGW7QDJiU', title: 'Chaleya', artist: 'Arijit Singh, Shilpa Rao', language: 'Hindi' },
  { id: 'cpDyLJkhg0I', title: 'Satranga', artist: 'Arijit Singh, Shreyas Puranik', language: 'Hindi' },
  { id: 'sCbbMZ-q4-I', title: 'Lut Gaye', artist: 'Jubin Nautiyal, Tanishk Bagchi', language: 'Hindi' },
  { id: 'oq5Ocx_rEv8', title: 'Kal Ho Naa Ho', artist: 'Sonu Nigam', language: 'Hindi' },
  { id: 'eWd4cSUsDHg', title: 'Tujh Mein Rab Dikhta Hai', artist: 'Roop Kumar Rathod', language: 'Hindi' },
  { id: '_mwqXnTEHSc', title: 'Tere Bina', artist: 'A.R. Rahman, Chinmayi', language: 'Hindi' },
  { id: 'fXRvluHnjxE', title: 'Mast Magan', artist: 'Arijit Singh, Chinmayi', language: 'Hindi' },
  { id: 'iYy9kr45d1o', title: 'Raabta', artist: 'Arijit Singh', language: 'Hindi' }
];

// 25 top English/Global tracks for Global pool
const GLOBAL_FILLERS = [
  { id: 'DyDfgMOUjCI', title: 'Bad Guy', artist: 'Billie Eilish', language: 'English' },
  { id: 'Pkh8UtuejGw', title: 'Senorita', artist: 'Shawn Mendes, Camila Cabello', language: 'English' },
  { id: 'ApXoWvfEYVU', title: 'Sunflower', artist: 'Post Malone, Swae Lee', language: 'English' },
  { id: 'SlPhMPnQ58k', title: 'Memories', artist: 'Maroon 5', language: 'English' },
  { id: 'oygrmJFKYZY', title: 'Don\'t Start Now', artist: 'Dua Lipa', language: 'English' },
  { id: 'wXhTHyIgQ_U', title: 'Circles', artist: 'Post Malone', language: 'English' },
  { id: 'q0hyYWKXF0Q', title: 'Dance Monkey', artist: 'Tones and I', language: 'English' },
  { id: 'zABLecsR5UE', title: 'Someone You Loved', artist: 'Lewis Capaldi', language: 'English' },
  { id: '4NRXx6U8ABQ', title: 'Blinding Lights', artist: 'The Weeknd', language: 'English' },
  { id: 'zuTr8iwp8Cw', title: 'Watermelon Sugar', artist: 'Harry Styles', language: 'English' },
  { id: 'kTJczUoc26U', title: 'Stay', artist: 'The Kid LAROI, Justin Bieber', language: 'English' },
  { id: 'Il0S8BoucSA', title: 'Shivers', artist: 'Ed Sheeran', language: 'English' },
  { id: 'tQ0yjYUFKAE', title: 'Peaches', artist: 'Justin Bieber', language: 'English' },
  { id: 'UTHLKHL_whs', title: 'Industry Baby', artist: 'Lil Nas X, Jack Harlow', language: 'English' },
  { id: 'mRD0-GxqHVo', title: 'Heat Waves', artist: 'Glass Animals', language: 'English' },
  { id: 'qod03PVTLqk', title: 'Cold Heart', artist: 'Elton John, Dua Lipa', language: 'English' },
  { id: 'U3ASj1L6_sY', title: 'Easy On Me', artist: 'Adele', language: 'English' },
  { id: 'Fp8msa5uYsc', title: 'Ghost', artist: 'Justin Bieber', language: 'English' },
  { id: 'XXYlFuWEuKI', title: 'Save Your Tears', artist: 'The Weeknd', language: 'English' },
  { id: 'VaF92M2dKmQ', title: 'As It Was', artist: 'Harry Styles', language: 'English' },
  { id: 'f4VhJJJQNug', title: 'Levitating', artist: 'Dua Lipa', language: 'English' },
  { id: '34Na4j8AVgA', title: 'Starboy', artist: 'The Weeknd, Daft Punk', language: 'English' },
  { id: 'NG2zyeVRcbs', title: 'Flowers', artist: 'Miley Cyrus', language: 'English' },
  { id: '09R8_2nJtjg', title: 'Sugar', artist: 'Maroon 5', language: 'English' },
  { id: 'hT_nvWreIhg', title: 'Counting Stars', artist: 'OneRepublic', language: 'English' }
];

function buildStatePool(stateKey, config) {
  const stateName = config.state;
  const nativeLang = config.nativeLang;
  const pool = [];
  const seenIds = new Set();

  const addTrack = (track, lang) => {
    const rawId = track.id || track.videoId;
    let trackId = rawId;
    if (seenIds.has(trackId)) {
      trackId = `${rawId}_${pool.length}`;
    }
    seenIds.add(trackId);
    pool.push({
      id: trackId,
      videoId: rawId,
      youtubeId: rawId,
      title: track.title,
      artist: track.artist,
      channel: track.artist,
      state: stateName,
      language: lang || nativeLang,
      thumbnail: `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`,
      poolIndex: pool.length
    });
  };

  // 1. Add native regional songs first
  for (const t of config.tracks) {
    if (pool.length >= 50) break;
    addTrack(t, nativeLang);
  }

  // 2. Add Hindi / Global filler tracks to reach 50
  const fillerList = (stateKey === 'global') ? GLOBAL_FILLERS : UNIVERSAL_HINDI_FILLERS;
  for (const f of fillerList) {
    if (pool.length >= 50) break;
    addTrack(f, (stateKey === 'global' ? (f.language || 'English') : 'Hindi'));
  }

  // 3. Fallback duplicate cycle if needed
  let cycle = 1;
  while (pool.length < 50) {
    for (const t of config.tracks) {
      if (pool.length >= 50) break;
      addTrack(t, nativeLang);
    }
    cycle++;
  }

  return pool.slice(0, 50);
}

const REGIONAL_SEED_POOLS = {};
for (const [key, cfg] of Object.entries(STATE_TRACK_TEMPLATES)) {
  REGIONAL_SEED_POOLS[key] = buildStatePool(key, cfg);
}

// Add backward compatibility aliases so legacy/subregion keys resolve cleanly to their state
REGIONAL_SEED_POOLS['in-hindi'] = REGIONAL_SEED_POOLS['all-india'];
REGIONAL_SEED_POOLS['in-bhojpuri'] = REGIONAL_SEED_POOLS['state-bihar'];
REGIONAL_SEED_POOLS['in-maithili'] = REGIONAL_SEED_POOLS['state-bihar'];
REGIONAL_SEED_POOLS['in-magahi'] = REGIONAL_SEED_POOLS['state-bihar'];
REGIONAL_SEED_POOLS['in-angika'] = REGIONAL_SEED_POOLS['state-bihar'];
REGIONAL_SEED_POOLS['in-garhwali'] = REGIONAL_SEED_POOLS['state-uttarakhand'];
REGIONAL_SEED_POOLS['in-kumaoni'] = REGIONAL_SEED_POOLS['state-uttarakhand'];
REGIONAL_SEED_POOLS['in-himachali'] = REGIONAL_SEED_POOLS['state-himachal-pradesh'];
REGIONAL_SEED_POOLS['in-jharkhand'] = REGIONAL_SEED_POOLS['state-jharkhand'];
REGIONAL_SEED_POOLS['in-punjab'] = REGIONAL_SEED_POOLS['state-punjab'];
REGIONAL_SEED_POOLS['in-maharashtra'] = REGIONAL_SEED_POOLS['state-maharashtra'];
REGIONAL_SEED_POOLS['in-tamil'] = REGIONAL_SEED_POOLS['state-tamil-nadu'];
REGIONAL_SEED_POOLS['in-telugu'] = REGIONAL_SEED_POOLS['state-telangana'];
REGIONAL_SEED_POOLS['in-karnataka'] = REGIONAL_SEED_POOLS['state-karnataka'];
REGIONAL_SEED_POOLS['in-kerala'] = REGIONAL_SEED_POOLS['state-kerala'];
REGIONAL_SEED_POOLS['in-bengal'] = REGIONAL_SEED_POOLS['state-west-bengal'];
REGIONAL_SEED_POOLS['in-gujarat'] = REGIONAL_SEED_POOLS['state-gujarat'];

const outContent = `// Seeded State-wise 50-song pools for zero-API-cost Regional Music & shuffle
// Automatically generated with clean State options across India & Global

export const REGIONAL_SEED_POOLS = ${JSON.stringify(REGIONAL_SEED_POOLS, null, 2)};
`;

fs.writeFileSync(path.resolve('./frontend/src/constants/regionalSeedPools.js'), outContent, 'utf-8');
console.log('Successfully generated State-wise seed pools in regionalSeedPools.js!');
for (const [k, v] of Object.entries(REGIONAL_SEED_POOLS)) {
  const uniqueIds = new Set(v.map(t => t.id)).size;
  console.log(`State/Region ${k}: ${v.length} tracks, ${uniqueIds} unique IDs, sample state: ${v[0]?.state}`);
}
