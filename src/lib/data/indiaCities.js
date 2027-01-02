// India's 28 states and 8 union territories with their main cities and tourist towns, for the
// Relationship Manager state / city picker (Super Admin). The state names match the backend list
// (pms-ota-backend src/common/geo/india-states.ts). Cities hotels already use are added to this list
// at run time, so a city missing here can still be picked (or typed under "Other city").

export const INDIA_CITIES = {
  'Andhra Pradesh': [
    'Visakhapatnam', 'Vijayawada', 'Guntur', 'Nellore', 'Kurnool', 'Tirupati', 'Rajahmundry', 'Kakinada',
    'Kadapa', 'Anantapur', 'Eluru', 'Ongole', 'Vizianagaram', 'Srikakulam', 'Chittoor', 'Machilipatnam',
    'Tenali', 'Proddatur', 'Hindupur', 'Bhimavaram', 'Amaravati', 'Srisailam', 'Puttaparthi', 'Araku Valley',
  ],
  'Arunachal Pradesh': [
    'Itanagar', 'Naharlagun', 'Tawang', 'Pasighat', 'Ziro', 'Bomdila', 'Dirang', 'Roing', 'Tezu', 'Along',
  ],
  Assam: [
    'Guwahati', 'Dibrugarh', 'Silchar', 'Jorhat', 'Tezpur', 'Nagaon', 'Tinsukia', 'Bongaigaon', 'Dhubri',
    'Sivasagar', 'Golaghat', 'Kaziranga', 'Majuli', 'Diphu', 'Haflong', 'North Lakhimpur',
  ],
  Bihar: [
    'Patna', 'Gaya', 'Bodh Gaya', 'Bhagalpur', 'Muzaffarpur', 'Darbhanga', 'Purnia', 'Arrah', 'Begusarai',
    'Katihar', 'Munger', 'Chapra', 'Hajipur', 'Sasaram', 'Rajgir', 'Nalanda', 'Motihari', 'Bettiah',
  ],
  Chhattisgarh: [
    'Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Durg', 'Rajnandgaon', 'Jagdalpur', 'Raigarh', 'Ambikapur',
    'Dhamtari', 'Chitrakote',
  ],
  Goa: [
    'Panaji', 'Margao', 'Vasco da Gama', 'Mapusa', 'Ponda', 'Calangute', 'Candolim', 'Baga', 'Anjuna',
    'Arambol', 'Colva', 'Palolem', 'Benaulim', 'Morjim', 'Old Goa',
  ],
  Gujarat: [
    'Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar', 'Gandhinagar', 'Junagadh', 'Anand',
    'Bharuch', 'Navsari', 'Morbi', 'Mehsana', 'Bhuj', 'Porbandar', 'Dwarka', 'Somnath', 'Veraval', 'Palanpur',
    'Vapi', 'Valsad', 'Saputara', 'Kevadia', 'Sasan Gir', 'Ambaji',
  ],
  Haryana: [
    'Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Hisar', 'Rohtak', 'Sonipat', 'Yamunanagar',
    'Panchkula', 'Kurukshetra', 'Bhiwani', 'Sirsa', 'Rewari', 'Jind', 'Manesar',
  ],
  'Himachal Pradesh': [
    'Shimla', 'Manali', 'Dharamshala', 'McLeod Ganj', 'Dalhousie', 'Kullu', 'Kasauli', 'Solan', 'Mandi',
    'Chamba', 'Bilaspur', 'Hamirpur', 'Una', 'Palampur', 'Kasol', 'Kufri', 'Chail', 'Khajjiar', 'Kaza',
    'Keylong', 'Narkanda', 'Bir', 'Jibhi', 'Tirthan Valley', 'Nahan',
  ],
  Jharkhand: [
    'Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Deoghar', 'Hazaribagh', 'Giridih', 'Ramgarh', 'Dumka',
    'Netarhat', 'Chaibasa',
  ],
  Karnataka: [
    'Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Dharwad', 'Belagavi', 'Kalaburagi', 'Davanagere', 'Ballari',
    'Shivamogga', 'Tumakuru', 'Udupi', 'Vijayapura', 'Hassan', 'Chikkamagaluru', 'Madikeri', 'Coorg', 'Hampi',
    'Hosapete', 'Gokarna', 'Karwar', 'Murudeshwar', 'Badami', 'Bidar', 'Mandya', 'Kabini', 'Sakleshpur',
    'Dandeli', 'Srirangapatna',
  ],
  Kerala: [
    'Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam', 'Kannur', 'Alappuzha', 'Kottayam',
    'Palakkad', 'Malappuram', 'Kasaragod', 'Munnar', 'Thekkady', 'Kumarakom', 'Varkala', 'Kovalam', 'Wayanad',
    'Vagamon', 'Guruvayur', 'Athirappilly', 'Bekal', 'Idukki', 'Pathanamthitta',
  ],
  'Madhya Pradesh': [
    'Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Rewa', 'Satna', 'Ratlam', 'Dewas',
    'Khajuraho', 'Pachmarhi', 'Omkareshwar', 'Maheshwar', 'Mandu', 'Orchha', 'Chitrakoot', 'Burhanpur',
    'Chhindwara', 'Katni', 'Shivpuri', 'Bandhavgarh', 'Kanha', 'Amarkantak', 'Sanchi',
  ],
  Maharashtra: [
    'Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Navi Mumbai', 'Aurangabad', 'Chhatrapati Sambhajinagar',
    'Solapur', 'Kolhapur', 'Amravati', 'Nanded', 'Sangli', 'Jalgaon', 'Akola', 'Latur', 'Ahmednagar',
    'Dhule', 'Chandrapur', 'Parbhani', 'Satara', 'Ratnagiri', 'Lonavala', 'Khandala', 'Mahabaleshwar',
    'Panchgani', 'Alibaug', 'Matheran', 'Shirdi', 'Igatpuri', 'Karjat', 'Malvan', 'Ganpatipule', 'Tarkarli',
    'Pandharpur', 'Lavasa', 'Bhandardara', 'Kalyan', 'Vasai-Virar', 'Palghar', 'Dapoli',
  ],
  Manipur: ['Imphal', 'Thoubal', 'Bishnupur', 'Churachandpur', 'Ukhrul', 'Moirang', 'Senapati'],
  Meghalaya: ['Shillong', 'Cherrapunji', 'Sohra', 'Tura', 'Jowai', 'Dawki', 'Mawlynnong', 'Nongpoh'],
  Mizoram: ['Aizawl', 'Lunglei', 'Champhai', 'Serchhip', 'Kolasib', 'Saiha'],
  Nagaland: ['Kohima', 'Dimapur', 'Mokokchung', 'Wokha', 'Mon', 'Tuensang', 'Zunheboto'],
  Odisha: [
    'Bhubaneswar', 'Cuttack', 'Puri', 'Rourkela', 'Berhampur', 'Sambalpur', 'Balasore', 'Konark', 'Gopalpur',
    'Chilika', 'Jharsuguda', 'Angul', 'Baripada', 'Koraput', 'Bhadrak', 'Paradip', 'Daringbadi',
  ],
  Punjab: [
    'Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali', 'Pathankot', 'Hoshiarpur',
    'Moga', 'Firozpur', 'Kapurthala', 'Phagwara', 'Anandpur Sahib', 'Rupnagar', 'Sangrur', 'Zirakpur',
  ],
  Rajasthan: [
    'Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner', 'Alwar', 'Bhilwara', 'Sikar', 'Pushkar',
    'Jaisalmer', 'Mount Abu', 'Chittorgarh', 'Sawai Madhopur', 'Ranthambore', 'Bharatpur', 'Bundi',
    'Kumbhalgarh', 'Mandawa', 'Nathdwara', 'Neemrana', 'Barmer', 'Pali', 'Tonk', 'Jhunjhunu', 'Sri Ganganagar',
  ],
  Sikkim: ['Gangtok', 'Pelling', 'Namchi', 'Lachung', 'Lachen', 'Ravangla', 'Yuksom', 'Mangan', 'Gyalshing'],
  'Tamil Nadu': [
    'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Tiruppur', 'Vellore',
    'Erode', 'Thoothukudi', 'Thanjavur', 'Dindigul', 'Kanchipuram', 'Kanyakumari', 'Nagercoil', 'Ooty',
    'Kodaikanal', 'Coonoor', 'Yercaud', 'Rameswaram', 'Mahabalipuram', 'Hosur',
    'Karaikudi', 'Kumbakonam', 'Chidambaram', 'Velankanni', 'Yelagiri', 'Valparai', 'Tiruvannamalai',
  ],
  Telangana: [
    'Hyderabad', 'Secunderabad', 'Warangal', 'Hanamkonda', 'Karimnagar', 'Nizamabad', 'Khammam', 'Ramagundam',
    'Mahbubnagar', 'Nalgonda', 'Adilabad', 'Siddipet', 'Suryapet', 'Miryalaguda', 'Mancherial', 'Sangareddy',
    'Medak', 'Kamareddy', 'Jagtial', 'Bhadrachalam', 'Yadagirigutta', 'Vikarabad', 'Shamshabad',
  ],
  Tripura: ['Agartala', 'Udaipur', 'Dharmanagar', 'Kailashahar', 'Belonia', 'Ambassa'],
  'Uttar Pradesh': [
    'Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Prayagraj', 'Ghaziabad', 'Noida', 'Greater Noida', 'Meerut',
    'Bareilly', 'Aligarh', 'Moradabad', 'Gorakhpur', 'Saharanpur', 'Jhansi', 'Mathura', 'Vrindavan', 'Ayodhya',
    'Firozabad', 'Muzaffarnagar', 'Shahjahanpur', 'Rampur', 'Etawah', 'Faizabad', 'Sarnath', 'Chitrakoot',
    'Mirzapur', 'Sultanpur', 'Fatehpur Sikri',
  ],
  Uttarakhand: [
    'Dehradun', 'Haridwar', 'Rishikesh', 'Mussoorie', 'Nainital', 'Haldwani', 'Roorkee', 'Rudrapur', 'Kashipur',
    'Almora', 'Ranikhet', 'Auli', 'Joshimath', 'Kedarnath', 'Badrinath', 'Jim Corbett', 'Ramnagar', 'Lansdowne',
    'Kausani', 'Pithoragarh', 'Munsiyari', 'Chopta', 'Bhimtal', 'Mukteshwar', 'Dhanaulti', 'Uttarkashi',
  ],
  'West Bengal': [
    'Kolkata', 'Howrah', 'Durgapur', 'Asansol', 'Siliguri', 'Darjeeling', 'Kalimpong', 'Bardhaman', 'Malda',
    'Kharagpur', 'Haldia', 'Digha', 'Mandarmani', 'Shantiniketan', 'Bolpur', 'Krishnanagar', 'Jalpaiguri',
    'Cooch Behar', 'Mirik', 'Kurseong', 'Sundarbans', 'Bishnupur', 'Murshidabad',
  ],
  'Andaman and Nicobar Islands': [
    'Port Blair', 'Havelock Island', 'Swaraj Dweep', 'Neil Island', 'Shaheed Dweep', 'Diglipur', 'Rangat',
    'Baratang', 'Car Nicobar',
  ],
  Chandigarh: ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Daman', 'Diu', 'Silvassa'],
  Delhi: ['New Delhi', 'Delhi', 'Dwarka', 'Rohini', 'Saket', 'Connaught Place', 'Karol Bagh', 'Paharganj', 'Aerocity'],
  'Jammu and Kashmir': [
    'Srinagar', 'Jammu', 'Gulmarg', 'Pahalgam', 'Sonamarg', 'Katra', 'Anantnag', 'Baramulla', 'Udhampur',
    'Patnitop', 'Kathua', 'Doda',
  ],
  Ladakh: ['Leh', 'Kargil', 'Nubra Valley', 'Pangong', 'Hunder', 'Diskit'],
  Lakshadweep: ['Kavaratti', 'Agatti', 'Bangaram', 'Minicoy', 'Kadmat'],
  Puducherry: ['Puducherry', 'Pondicherry', 'Karaikal', 'Mahe', 'Yanam', 'Auroville'],
};

/** The state names in picker order (states A to Z, then union territories). */
export const INDIA_STATES = Object.keys(INDIA_CITIES);

/** "  Navi   MUMBAI " -> "navi mumbai" (the backend's city key). */
export const cityKey = (label) => String(label ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** The state a city belongs to in the list (first match), or ''. */
export function stateOfCity(city) {
  const k = cityKey(city);
  if (!k) return '';
  return INDIA_STATES.find((s) => INDIA_CITIES[s].some((c) => cityKey(c) === k)) ?? '';
}
