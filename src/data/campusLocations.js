export const campusLocations = [
  { id: "01", name: "Main Gate", lat: 13.171743738484725, lng: 77.5361328949389, category: "Entry & Transport" },
  { id: "02", name: "Gate 2", lat: 13.171851314891654, lng: 77.53715539169369, category: "Entry & Transport" },
  { id: "03", name: "Student Parking", lat: 13.171719305379035, lng: 77.5356328808198, category: "Parking" },
  { id: "04", name: "Bus Boarding Point", lat: 13.169945320724635, lng: 77.5353116890314, category: "Entry & Transport" },
  { id: "05", name: "Bus Point 2", lat: 13.170798846633843, lng: 77.53579146478386, category: "Entry & Transport" },
  { id: "06", name: "Football Court", lat: 13.170304987611642, lng: 77.53267329231704, category: "Sports" },
  { id: "07", name: "Basketball Court", lat: 13.169826148128921, lng: 77.53417687743284, category: "Sports" },
  { id: "08", name: "Fountain", lat: 13.169267364897568, lng: 77.53497027794903, category: "Facilities" },
  { id: "09", name: "Hostel Mess", lat: 13.169419967064252, lng: 77.53627000442849, category: "Food" },
  { id: "10", name: "HR Block", lat: 13.168866879942337, lng: 77.53469788557344, category: "Facilities" },
  { id: "11", name: "Library", lat: 13.168532412659596, lng: 77.53526814631118, category: "Facilities" },
  { id: "12", name: "DSA", lat: 13.16848409660854, lng: 77.53544248990536, category: "Facilities" },
  { id: "13", name: "MBA Block", lat: 13.168329882045231, lng: 77.53535663487321, category: "Facilities" },
  { id: "14", name: "Auditorium", lat: 13.168401309823068, lng: 77.5359872586351, category: "Facilities" },
  { id: "15", name: "D Block", lat: 13.169345197411685, lng: 77.53348584781706, category: "Facilities" },
  { id: "16", name: "E Block", lat: 13.169052690266266, lng: 77.53338124167041, category: "Facilities" },
  { id: "17", name: "F Block", lat: 13.168671385772729, lng: 77.53326054226834, category: "Facilities" },
  { id: "18", name: "L Block", lat: 13.168344925984144, lng: 77.53313179624169, category: "Facilities" },
  { id: "19", name: "S Block", lat: 13.167780802434644, lng: 77.53324981343842, category: "Facilities" },
  { id: "20", name: "U Block", lat: 13.167360320603017, lng: 77.53333832633982, category: "Facilities" },
  { id: "21", name: "R Block", lat: 13.167465424195433, lng: 77.53361998651724, category: "Facilities" },
  { id: "22", name: "Q Block", lat: 13.167729204685687, lng: 77.53346173619279, category: "Facilities" },
  { id: "23", name: "P Block", lat: 13.167823225391484, lng: 77.53375946139472, category: "Facilities" },
  { id: "24", name: "N Block", lat: 13.168251541459805, lng: 77.53367631290752, category: "Facilities" },
  { id: "25", name: "K Block", lat: 13.168491816007087, lng: 77.5340384111254, category: "Facilities" },
  { id: "26", name: "J Block", lat: 13.168651128342727, lng: 77.53386406754763, category: "Facilities" },
  { id: "27", name: "H Block", lat: 13.168784323832002, lng: 77.53412424179595, category: "Facilities" },
  { id: "28", name: "Registrar's Office", lat: 13.16909666610771, lng: 77.53398536435165, category: "Facilities" },
  { id: "29", name: "Fee Counter", lat: 13.168738803094275, lng: 77.53529092532665, category: "Facilities" },
  { id: "30", name: "Controller of Examination", lat: 13.168507686365986, lng: 77.53493279575387, category: "Facilities" },
  { id: "31", name: "Volleyball Nets", lat: 13.169797852069536, lng: 77.5343909895163, category: "Sports" },
  { id: "32", name: "Cricket Nets", lat: 13.169565413813947, lng: 77.53444731590297, category: "Sports" },
  { id: "33", name: "Medical Room", lat: 13.168782730325404, lng: 77.53490435368028, category: "Facilities" },
  { id: "34", name: "Main Lawn", lat: 13.169786740182337, lng: 77.53565695104115, category: "Facilities" },
  { id: "35", name: "Canteen", lat: 13.168409990216684, lng: 77.53632378597047, category: "Food" },
];

console.log("Total campus locations:", campusLocations.length);

// Automatically calculate the center of all campus locations
export const CAMPUS_CENTER = {
  lat:
    campusLocations.reduce((sum, location) => sum + location.lat, 0) /
    campusLocations.length,

  lng:
    campusLocations.reduce((sum, location) => sum + location.lng, 0) /
    campusLocations.length,
};

export const locations = campusLocations;