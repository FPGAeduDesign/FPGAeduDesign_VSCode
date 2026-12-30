const vscode = acquireVsCodeApi();

window.addEventListener('load', main);

const TEMPLATES = {
    'Tang Nano 9K': {
        'Clock': [
            {name: 'clk', location: '52', pullMode: 'Pull Up', standard: 'LVCMOS33'}
        ],
        'LEDs': [
            {name: 'led[0]', location: '10', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[1]', location: '11', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[2]', location: '13', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[3]', location: '14', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[4]', location: '15', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[5]', location: '16', standard: 'LVCMOS18', drive: '8ma'}
        ],
        'Buttons': [
            {name: 'btn1', location: '3', standard: 'LVCMOS18'},
            {name: 'btn2', location: '4', standard: 'LVCMOS18'}
        ],
        'SD Card': [
            {name: 'sdClk', location: '36', standard: 'LVCMOS33'},
            {name: 'sdMiso', location: '39', standard: 'LVCMOS33'},
            {name: 'sdMosi', location: '37', standard: 'LVCMOS33'},
            {name: 'sdCs', location: '38', standard: 'LVCMOS33'}
        ],
        'Flash': [
            {name: 'flashClk', location: '59', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashMiso', location: '62', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashMosi', location: '61', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashCs', location: '60', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'}
        ],
        'UART': [
            {name: 'uartTx', location: '17', standard: 'LVCMOS33', pullMode: 'Pull Up'},
            {name: 'uartRx', location: '18', standard: 'LVCMOS33', pullMode: 'Pull Up'}
        ],
        'HDMI': [
            {name: 'hdmiTmdsData[0]', location: '71,70', drive: '8ma'},
            {name: 'hdmiTmdsData[1]', location: '73,72', drive: '8ma'},
            {name: 'hdmiTmdsData[2]', location: '75,74', drive: '8ma'},
            {name: 'hdmiTmdsClk', location: '69,68', drive: '8ma'}
        ]
    },
    'Tang Nano 20K': {
        'Clock': [
            {name: 'clk', location: '4', pullMode: 'Pull Up', standard: 'LVCMOS33'}
        ],
        'LEDs': [
            {name: 'led[0]', location: '20', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[1]', location: '19', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[2]', location: '18', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[3]', location: '17', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[4]', location: '16', standard: 'LVCMOS18', drive: '8ma'},
            {name: 'led[5]', location: '15', standard: 'LVCMOS18', drive: '8ma'}
        ],
        'Buttons': [
            {name: 'btn1', location: '88', standard: 'LVCMOS33'},
            {name: 'btn2', location: '87', standard: 'LVCMOS33'}
        ],
        'UART': [
            {name: 'uartTx', location: '69', standard: 'LVCMOS33', pullMode: 'Pull Up'},
            {name: 'uartRx', location: '70', standard: 'LVCMOS33', pullMode: 'Pull Up'}
        ],
        'HDMI': [
            {name: 'hdmiTmdsData[0]', location: '35,36', drive: '8ma'},
            {name: 'hdmiTmdsData[1]', location: '37,38', drive: '8ma'},
            {name: 'hdmiTmdsData[2]', location: '39,40', drive: '8ma'},
            {name: 'hdmiTmdsClk', location: '33,34', drive: '8ma'}
        ],
    },
    'Tang Nano 4K': {
        'Clock': [
            {name: 'clk', location: '45', pullMode: 'Pull Up', standard: 'LVCMOS33'}
        ],
        'LED': [
            {name: 'led', location: '10', standard: 'LVCMOS33', drive: '8ma'}
        ],
        'HDMI': [
            {name: 'hdmiTmdsData[0]', location: '30,29', drive: '4ma'},
            {name: 'hdmiTmdsData[1]', location: '32,31', drive: '4ma'},
            {name: 'hdmiTmdsData[2]', location: '35,34', drive: '4ma'},
            {name: 'hdmiTmdsClk', location: '28,27', drive: '4ma'}
        ],
        'Button': [
            {name: 'btn1', location: '14', standard: 'LVCMOS18'},
            {name: 'btn2', location: '15', standard: 'LVCMOS18'}
        ],
        'Flash': [
            {name: 'flashClk', location: '1', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashMiso', location: '47', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashMosi', location: '48', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'},
            {name: 'flashCs', location: '2', standard: 'LVCMOS33', pullMode: 'Pull Up', drive: '8ma'}
        ],
    },
    'Tang Nano 1K': {
        'Clock': [
            {name: 'clk', location: '47', pullMode: 'Pull Up', standard: 'LVCMOS33'}
        ],
        'LED': [
            {name: 'ledR', location: '9', standard: 'LVCMOS33', drive: '8ma'},
            {name: 'ledB', location: '10', standard: 'LVCMOS33', drive: '8ma'},
            {name: 'ledG', location: '11', standard: 'LVCMOS33', drive: '8ma'}
        ],
        'Button': [
            {name: 'btn1', location: '13', standard: 'LVCMOS33'},
            {name: 'btn2', location: '44', standard: 'LVCMOS33'}
        ],
    },
    'Tang Nano': {
        'Clock': [
            {name: 'clk', location: '35'}
        ],
        'LED': [
            {name: 'ledR', location: '18'},
            {name: 'ledB', location: '17'},
            {name: 'ledG', location: '16'}
        ],
        'Button': [
            {name: 'btn1', location: '14'},
            {name: 'btn2', location: '15'}
        ],
    },
    'iCEBreaker': {
        'Clock': [
            {name: 'clk', location: '35'}
        ],
        'UART': [
            {name: 'uartTx', location: '9'},
            {name: 'uartRx', location: '6'}
        ],
        'Button': [
            {name: 'btn', location: '10'},
        ],
        'LEDs': [
            {name: 'ledG', location: '37'},
            {name: 'ledR', location: '11'}
        ],
        'Extension LEDs': [
            {name: 'led[0]', location: '26'},
            {name: 'led[1]', location: '23'},
            {name: 'led[2]', location: '27'},
            {name: 'led[3]', location: '21'},
            {name: 'led[4]', location: '25'},
        ],
        'Extension Buttons': [
            {name: 'btn[0]', location: '20'},
            {name: 'btn[1]', location: '19'},
            {name: 'btn[2]', location: '18'},
        ]
    },
    'iCEStick': {
        'Clock': [
            {name: 'clk', location: '21'}
        ],
        'LEDs': [
            {name: 'led[0]', location: '95'},
            {name: 'led[1]', location: '96'},
            {name: 'led[2]', location: '97'},
            {name: 'led[3]', location: '98'},
            {name: 'led[4]', location: '99'},
        ],
        'UART': [
            {name: 'uartTx', location: '8'},
            {name: 'uartRx', location: '9'}
        ],
        'IR': [
            {name: 'irTx', location: '105'},
            {name: 'irRx', location: '106'},
            {name: 'irSD', location: '107'}
        ]
    },
    'Orange Crab': {
        'Clock': [
            {name: 'clk', location: 'A9', frequency: '48', standard: 'LVCMOS33'}
        ],
        'RGB LED': [
            {name: 'ledR', location: 'K4', standard: 'LVCMOS33'},
            {name: 'ledG', location: 'M3', standard: 'LVCMOS33'},
            {name: 'ledB', location: 'J3', standard: 'LVCMOS33'}
        ],
        'Buttons': [
            {name: 'btn1', location: 'J17', standard: 'LVCMOS33'},
            {name: 'btn2', location: 'V17', standard: 'LVCMOS33'}
        ]
    },
    'UPduino 3.1': {
        'Global Pins': [
            {name: 'G0', location: '34'},
            {name: 'G1', location: '37'},
            {name: 'G3', location: '20'},
            {name: 'G6', location: '44'},
        ],
        'Flash SPI': [
            {name: 'MOSI', location: '14'},
            {name: 'MISO', location: '17'},
            {name: 'SCK',  location: '15'},
            {name: 'nCS',  location: '16'},
        ],
        'RGB LED': [
            {name: 'ledB', location: '39'},
            {name: 'ledG', location: '40'},
            {name: 'ledR', location: '41'}
        ]
    },

}

// Pad centers at a board image width of 600 CSS pixels, shared by image and hitboxes.
const pinLocations = {
    "Tang Nano 9K": [
        { x: 48.5, y: 43.5, pinNumber: 63 },
        { x: 66.5, y: 43.5, pinNumber: 86 },
        { x: 85.5, y: 43.5, pinNumber: 85 },
        { x: 104.5, y: 43.5, pinNumber: 84 },
        { x: 123.5, y: 43.5, pinNumber: 83 },
        { x: 142.5, y: 43.5, pinNumber: 82 },
        { x: 161.5, y: 43.5, pinNumber: 81 },
        { x: 179.5, y: 43.5, pinNumber: 80 },
        { x: 198.5, y: 43.5, pinNumber: 79 },
        { x: 217.5, y: 43.5, pinNumber: 77 },
        { x: 236.5, y: 43.5, pinNumber: 76 },
        { x: 255.5, y: 43.5, pinNumber: 75 },
        { x: 274.5, y: 43.5, pinNumber: 74 },
        { x: 293.5, y: 43.5, pinNumber: 73 },
        { x: 312.5, y: 43.5, pinNumber: 72 },
        { x: 331.5, y: 43.5, pinNumber: 71 },
        { x: 350.5, y: 43.5, pinNumber: 70 },
        { x: 387.5, y: 43.5, pinNumber: 48 },
        { x: 406.5, y: 43.5, pinNumber: 49 },
        { x: 425.5, y: 43.5, pinNumber: 31 },
        { x: 444.5, y: 43.5, pinNumber: 32 },
        { x: 48.5, y: 213.5, pinNumber: 38 },
        { x: 66.5, y: 213.5, pinNumber: 37 },
        { x: 85.5, y: 213.5, pinNumber: 36 },
        { x: 104.5, y: 213.5, pinNumber: 39 },
        { x: 123.5, y: 213.5, pinNumber: 25 },
        { x: 142.5, y: 213.5, pinNumber: 26 },
        { x: 161.5, y: 213.5, pinNumber: 27 },
        { x: 179.5, y: 213.5, pinNumber: 28 },
        { x: 198.5, y: 213.5, pinNumber: 29 },
        { x: 217.5, y: 213.5, pinNumber: 30 },
        { x: 236.5, y: 213.5, pinNumber: 33 },
        { x: 255.5, y: 213.5, pinNumber: 34 },
        { x: 274.5, y: 213.5, pinNumber: 40 },
        { x: 293.5, y: 213.5, pinNumber: 35 },
        { x: 312.5, y: 213.5, pinNumber: 41 },
        { x: 331.5, y: 213.5, pinNumber: 42 },
        { x: 350.5, y: 213.5, pinNumber: 51 },
        { x: 369.5, y: 213.5, pinNumber: 53 },
        { x: 387.5, y: 213.5, pinNumber: 54 },
        { x: 406.5, y: 213.5, pinNumber: 55 },
        { x: 425.5, y: 213.5, pinNumber: 56 },
        { x: 444.5, y: 213.5, pinNumber: 57 },
        { x: 463.5, y: 213.5, pinNumber: 68 },
        { x: 482.5, y: 213.5, pinNumber: 69 },
    ],
    "Tang Nano 20K": [
        { x: 136.5, y: 44.0, pinNumber: 76 },
        { x: 156.0, y: 44.0, pinNumber: 80 },
        { x: 176.42, y: 43.98, pinNumber: 42 },
        { x: 197.0, y: 44.0, pinNumber: 41 },
        { x: 217.5, y: 44.0, pinNumber: 56 },
        { x: 238.0, y: 44.0, pinNumber: 54 },
        { x: 258.5, y: 44.0, pinNumber: 51 },
        { x: 279.0, y: 44.0, pinNumber: 48 },
        { x: 299.5, y: 44.0, pinNumber: 55 },
        { x: 320.0, y: 44.0, pinNumber: 49 },
        { x: 340.58, y: 43.98, pinNumber: 86 },
        { x: 361.0, y: 44.0, pinNumber: 79 },
        { x: 421.58, y: 43.98, pinNumber: 72 },
        { x: 442.0, y: 44.0, pinNumber: 71 },
        { x: 462.67, y: 44.0, pinNumber: 53 },
        { x: 483.07, y: 43.95, pinNumber: 52 },
        { x: 95.39, y: 212.39, pinNumber: 73 },
        { x: 115.98, y: 212.42, pinNumber: 74 },
        { x: 136.43, y: 212.32, pinNumber: 75 },
        { x: 156.0, y: 212.5, pinNumber: 85 },
        { x: 176.39, y: 212.39, pinNumber: 77 },
        { x: 196.98, y: 212.42, pinNumber: 15 },
        { x: 217.43, y: 212.32, pinNumber: 16 },
        { x: 238.0, y: 212.5, pinNumber: 27 },
        { x: 258.5, y: 212.35, pinNumber: 28 },
        { x: 279.0, y: 212.5, pinNumber: 25 },
        { x: 299.57, y: 212.32, pinNumber: 26 },
        { x: 320.02, y: 212.42, pinNumber: 29 },
        { x: 340.61, y: 212.39, pinNumber: 30 },
        { x: 361.0, y: 212.5, pinNumber: 31 },
        { x: 380.57, y: 212.32, pinNumber: 17 },
        { x: 401.02, y: 212.42, pinNumber: 20 },
        { x: 421.61, y: 212.39, pinNumber: 19 },
        { x: 442.0, y: 212.5, pinNumber: 18 },
    ],
    "Tang Nano 4K": [
        { x: 70.0, y: 36.0, pinNumber: 14 },
        { x: 93.0, y: 36.0, pinNumber: 7 },
        { x: 116.0, y: 36.0, pinNumber: 4 },
        { x: 139.0, y: 36.0, pinNumber: 3 },
        { x: 162.0, y: 36.0, pinNumber: 6 },
        { x: 231.0, y: 36.0, pinNumber: 44 },
        { x: 254.0, y: 36.0, pinNumber: 46 },
        { x: 277.0, y: 36.0, pinNumber: 1 },
        { x: 300.0, y: 36.0, pinNumber: 48 },
        { x: 323.0, y: 36.0, pinNumber: 47 },
        { x: 346.0, y: 36.0, pinNumber: 43 },
        { x: 369.0, y: 36.0, pinNumber: 42 },
        { x: 392.0, y: 36.0, pinNumber: 41 },
        { x: 415.0, y: 36.0, pinNumber: 40 },
        { x: 438.0, y: 36.0, pinNumber: 39 },
        { x: 461.0, y: 36.0, pinNumber: 10 },
        { x: 484.0, y: 36.0, pinNumber: 35 },
        { x: 507.0, y: 36.0, pinNumber: 34 },
        { x: 530.0, y: 36.0, pinNumber: 32 },
        { x: 553.0, y: 36.0, pinNumber: 31 },
        { x: 70.0, y: 221.0, pinNumber: 15 },
        { x: 185.0, y: 221.0, pinNumber: 2 },
        { x: 208.0, y: 221.0, pinNumber: 33 },
        { x: 231.0, y: 221.0, pinNumber: 8 },
        { x: 254.0, y: 221.0, pinNumber: 9 },
        { x: 277.0, y: 221.0, pinNumber: 16 },
        { x: 300.0, y: 221.0, pinNumber: 13 },
        { x: 323.0, y: 221.0, pinNumber: 17 },
        { x: 346.0, y: 221.0, pinNumber: 18 },
        { x: 369.0, y: 221.0, pinNumber: 19 },
        { x: 392.0, y: 221.0, pinNumber: 20 },
        { x: 415.0, y: 221.0, pinNumber: 21 },
        { x: 438.0, y: 221.0, pinNumber: 22 },
        { x: 461.0, y: 221.0, pinNumber: 23 },
        { x: 484.0, y: 221.0, pinNumber: 27 },
        { x: 507.0, y: 221.0, pinNumber: 28 },
        { x: 530.0, y: 221.0, pinNumber: 29 },
        { x: 553.0, y: 221.0, pinNumber: 30 },
    ],
    "Tang Nano 1K": [
        { x: 33.5, y: 45.5, pinNumber: 28 },
        { x: 57.0, y: 46.0, pinNumber: 27 },
        { x: 81.0, y: 46.0, pinNumber: 15 },
        { x: 105.0, y: 46.0, pinNumber: 16 },
        { x: 129.0, y: 46.0, pinNumber: 17 },
        { x: 153.0, y: 46.0, pinNumber: 18 },
        { x: 176.0, y: 46.0, pinNumber: 22 },
        { x: 200.0, y: 46.0, pinNumber: 23 },
        { x: 223.0, y: 46.0, pinNumber: 24 },
        { x: 247.0, y: 46.0, pinNumber: 10 },
        { x: 271.0, y: 46.0, pinNumber: 9 },
        { x: 294.0, y: 46.0, pinNumber: 11 },
        { x: 318.0, y: 46.0, pinNumber: 46 },
        { x: 342.0, y: 46.0, pinNumber: 45 },
        { x: 365.0, y: 46.0, pinNumber: 47 },
        { x: 482.0, y: 46.0, pinNumber: 13 },
        { x: 33.5, y: 209.5, pinNumber: 31 },
        { x: 57.0, y: 210.0, pinNumber: 30 },
        { x: 81.0, y: 210.0, pinNumber: 29 },
        { x: 105.0, y: 210.0, pinNumber: 19 },
        { x: 129.0, y: 210.0, pinNumber: 20 },
        { x: 153.0, y: 210.0, pinNumber: 34 },
        { x: 176.0, y: 210.0, pinNumber: 35 },
        { x: 200.0, y: 210.0, pinNumber: 42 },
        { x: 223.0, y: 210.0, pinNumber: 39 },
        { x: 247.0, y: 210.0, pinNumber: 38 },
        { x: 271.0, y: 210.0, pinNumber: 41 },
        { x: 294.0, y: 210.0, pinNumber: 40 },
        { x: 318.0, y: 210.0, pinNumber: 26 },
        { x: 342.0, y: 210.0, pinNumber: 29 },
        { x: 365.0, y: 210.0, pinNumber: 30 },
        { x: 482.0, y: 210.0, pinNumber: 44 },
    ],
    "Tang Nano": [
        { x: 103.0, y: 74.0, pinNumber: 7 },
        { x: 103.0, y: 49.0, pinNumber: 4 },
        { x: 126.0, y: 49.0, pinNumber: 14 },
        { x: 242.0, y: 49.0, pinNumber: 13 },
        { x: 265.0, y: 49.0, pinNumber: 9 },
        { x: 288.0, y: 49.0, pinNumber: 8 },
        { x: 311.0, y: 49.0, pinNumber: 5 },
        { x: 334.0, y: 49.0, pinNumber: 46 },
        { x: 357.0, y: 49.0, pinNumber: 10 },
        { x: 380.0, y: 49.0, pinNumber: 11 },
        { x: 403.0, y: 49.0, pinNumber: 45 },
        { x: 426.0, y: 49.0, pinNumber: 44 },
        { x: 450.0, y: 49.0, pinNumber: 43 },
        { x: 473.0, y: 49.0, pinNumber: 42 },
        { x: 496.0, y: 49.0, pinNumber: 41 },
        { x: 519.0, y: 49.0, pinNumber: 40 },
        { x: 542.0, y: 49.0, pinNumber: 39 },
        { x: 564.5, y: 49.5, pinNumber: 38 },
        { x: 103.0, y: 185.0, pinNumber: 3 },
        { x: 103.0, y: 210.0, pinNumber: 6 },
        { x: 126.0, y: 210.0, pinNumber: 15 },
        { x: 195.0, y: 210.0, pinNumber: 23 },
        { x: 218.0, y: 210.0, pinNumber: 19 },
        { x: 242.0, y: 210.0, pinNumber: 24 },
        { x: 265.0, y: 210.0, pinNumber: 22 },
        { x: 288.0, y: 210.0, pinNumber: 21 },
        { x: 311.0, y: 210.0, pinNumber: 20 },
        { x: 334.0, y: 210.0, pinNumber: 18 },
        { x: 357.0, y: 210.0, pinNumber: 17 },
        { x: 380.0, y: 210.0, pinNumber: 16 },
        { x: 403.0, y: 210.0, pinNumber: 34 },
        { x: 426.0, y: 210.0, pinNumber: 33 },
        { x: 450.0, y: 210.0, pinNumber: 32 },
        { x: 473.0, y: 210.0, pinNumber: 31 },
        { x: 496.0, y: 210.0, pinNumber: 30 },
        { x: 519.0, y: 210.0, pinNumber: 29 },
        { x: 542.0, y: 210.0, pinNumber: 28 },
        { x: 564.5, y: 210.5, pinNumber: 27 },
    ],
    "Orange Crab": [
        { x: 291.0, y: 30.0, pinNumber: "J2" },
        { x: 316.0, y: 30.0, pinNumber: "H2" },
        { x: 341.0, y: 30.0, pinNumber: "A8" },
        { x: 366.0, y: 30.0, pinNumber: "B8" },
        { x: 391.0, y: 30.0, pinNumber: "C8" },
        { x: 416.0, y: 30.0, pinNumber: "B9" },
        { x: 441.0, y: 30.0, pinNumber: "B10" },
        { x: 466.0, y: 30.0, pinNumber: "C9" },
        { x: 494.0, y: 30.0, pinNumber: "C10" },
        { x: 116.0, y: 229.0, pinNumber: "T15" },
        { x: 216.0, y: 229.0, pinNumber: "L4" },
        { x: 241.0, y: 229.0, pinNumber: "N3" },
        { x: 266.0, y: 229.0, pinNumber: "N4" },
        { x: 291.0, y: 229.0, pinNumber: "H4" },
        { x: 316.0, y: 229.0, pinNumber: "G4" },
        { x: 341.0, y: 229.0, pinNumber: "T17" },
        { x: 366.0, y: 229.0, pinNumber: "R17" },
        { x: 391.0, y: 229.0, pinNumber: "N16" },
        { x: 416.0, y: 229.0, pinNumber: "N15" },
        { x: 441.0, y: 229.0, pinNumber: "N17" },
        { x: 466.0, y: 229.0, pinNumber: "M18" },
    ],
    "iCEBreaker": [
        { x: 110.37, y: 21.37, pinNumber: 3 },
        { x: 127.28, y: 21.41, pinNumber: 48 },
        { x: 143.72, y: 21.41, pinNumber: 46 },
        { x: 160.63, y: 21.37, pinNumber: 44 },
        { x: 110.5, y: 38.0, pinNumber: 4 },
        { x: 127.24, y: 38.24, pinNumber: 2 },
        { x: 143.76, y: 38.24, pinNumber: 47 },
        { x: 160.59, y: 38.28, pinNumber: 45 },
        { x: 259.28, y: 21.41, pinNumber: 42 },
        { x: 275.72, y: 21.41, pinNumber: 36 },
        { x: 292.63, y: 21.37, pinNumber: 32 },
        { x: 309.5, y: 21.33, pinNumber: 28 },
        { x: 259.06, y: 38.06, pinNumber: 43 },
        { x: 275.76, y: 38.24, pinNumber: 38 },
        { x: 292.59, y: 38.28, pinNumber: 34 },
        { x: 309.5, y: 38.21, pinNumber: 31 },
        { x: 142.63, y: 221.63, pinNumber: 39 },
        { x: 159.5, y: 221.67, pinNumber: 41 },
        { x: 142.5, y: 238.5, pinNumber: 40 },
        { x: 226.5, y: 238.5, pinNumber: 16 },
        { x: 243.5, y: 238.5, pinNumber: 15 },
        { x: 260.33, y: 238.5, pinNumber: 17 },
        { x: 277.21, y: 238.5, pinNumber: 14 },
        { x: 293.79, y: 238.5, pinNumber: 12 },
        { x: 310.67, y: 238.5, pinNumber: 13 },
        { x: 360.0, y: 88.5, pinNumber: 27 },
        { x: 375.5, y: 88.5, pinNumber: 26 },
        { x: 359.72, y: 105.41, pinNumber: 25 },
        { x: 375.5, y: 105.33, pinNumber: 23 },
        { x: 359.76, y: 122.24, pinNumber: 21 },
        { x: 375.5, y: 122.21, pinNumber: 20 },
        { x: 359.76, y: 138.76, pinNumber: 19 },
        { x: 375.5, y: 138.79, pinNumber: 18 },
        { x: 416.33, y: 88.5, pinNumber: 26 },
        { x: 433.0, y: 88.5, pinNumber: 27 },
        { x: 416.37, y: 105.37, pinNumber: 23 },
        { x: 433.28, y: 105.41, pinNumber: 25 },
        { x: 416.41, y: 122.28, pinNumber: 20 },
        { x: 433.24, y: 122.24, pinNumber: 21 },
        { x: 416.41, y: 138.72, pinNumber: 18 },
        { x: 433.24, y: 138.76, pinNumber: 19 },
    ],
    "iCEStick": [
        { x: 434.5, y: 68.5, pinNumber: 119 },
        { x: 448.5, y: 68.5, pinNumber: 118 },
        { x: 463.5, y: 68.5, pinNumber: 117 },
        { x: 477.5, y: 68.5, pinNumber: 116 },
        { x: 492.5, y: 68.5, pinNumber: 115 },
        { x: 506.5, y: 68.5, pinNumber: 114 },
        { x: 521.5, y: 68.5, pinNumber: 113 },
        { x: 535.5, y: 68.5, pinNumber: 112 },
        { x: 434.5, y: 192.5, pinNumber: 44 },
        { x: 448.5, y: 192.5, pinNumber: 45 },
        { x: 463.5, y: 192.5, pinNumber: 47 },
        { x: 477.5, y: 192.5, pinNumber: 48 },
        { x: 492.5, y: 192.5, pinNumber: 56 },
        { x: 506.5, y: 192.5, pinNumber: 60 },
        { x: 521.5, y: 192.5, pinNumber: 61 },
        { x: 535.5, y: 192.5, pinNumber: 62 },
        { x: 521.5, y: 123.5, pinNumber: 91 },
        { x: 534.5, y: 123.5, pinNumber: 81 },
        { x: 521.5, y: 135.5, pinNumber: 90 },
        { x: 534.5, y: 135.5, pinNumber: 80 },
        { x: 521.5, y: 148.5, pinNumber: 88 },
        { x: 534.5, y: 148.5, pinNumber: 79 },
        { x: 521.5, y: 160.5, pinNumber: 87 },
        { x: 534.5, y: 160.5, pinNumber: 78 },
    ],
    "UPduino 3.1": [
        { x: 24, y: 31.2, pinNumber: 28 },
        { x: 48, y: 31.2, pinNumber: 38 },
        { x: 72, y: 31.2, pinNumber: 42 },
        { x: 96, y: 31.2, pinNumber: 36 },
        { x: 120, y: 31.2, pinNumber: 43 },
        { x: 144, y: 31.2, pinNumber: 34 },
        { x: 168, y: 31.2, pinNumber: 37 },
        { x: 192, y: 31.2, pinNumber: 31 },
        { x: 216, y: 31.2, pinNumber: 35 },
        { x: 240, y: 31.2, pinNumber: 32 },
        { x: 264, y: 31.2, pinNumber: 27 },
        { x: 288, y: 31.2, pinNumber: 26 },
        { x: 312, y: 31.2, pinNumber: 25 },
        { x: 336, y: 31.2, pinNumber: 23 },
        { x: 435, y: 31.2, pinNumber: 39 },
        { x: 460, y: 31.2, pinNumber: 40 },
        { x: 483, y: 31.2, pinNumber: 41 },
        { x: 24, y: 199.2, pinNumber: 2 },
        { x: 48, y: 199.2, pinNumber: 46 },
        { x: 72, y: 199.2, pinNumber: 47 },
        { x: 96, y: 199.2, pinNumber: 45 },
        { x: 120, y: 199.2, pinNumber: 48 },
        { x: 144, y: 199.2, pinNumber: 3 },
        { x: 168, y: 199.2, pinNumber: 4 },
        { x: 192, y: 199.2, pinNumber: 44 },
        { x: 216, y: 199.2, pinNumber: 6 },
        { x: 240, y: 199.2, pinNumber: 9 },
        { x: 264, y: 199.2, pinNumber: 11 },
        { x: 288, y: 199.2, pinNumber: 18 },
        { x: 312, y: 199.2, pinNumber: 19 },
        { x: 336, y: 199.2, pinNumber: 13 },
        { x: 360, y: 199.2, pinNumber: 21 },
        { x: 384, y: 199.2, pinNumber: 12 },
        { x: 460, y: 199.2, pinNumber: 10 },
        { x: 483, y: 199.2, pinNumber: 20 },
        { x: 507, y: 199.2, pinNumber: 14 },
        { x: 531, y: 199.2, pinNumber: 17 },
        { x: 555, y: 199.2, pinNumber: 15 },
        { x: 579, y: 199.2, pinNumber: 16 },
    ],
};

const getBoardImages = () => {
    const tangnano20kBoard = document.getElementById('tangnano20k-board');
    const tangnano9kBoard = document.getElementById('tangnano9k-board');
    const tangnano4kBoard = document.getElementById('tangnano4k-board');
    const tangnano1kBoard = document.getElementById('tangnano1k-board');
    const tangnanoBoard = document.getElementById('tangnano-board');
    const orangeCrabBoard = document.getElementById('orangecrab-board');
    const icebreakerBoard = document.getElementById('icebreaker-board');
    const icestickBoard = document.getElementById('icestick-board');
    const upduinoBoard31 = document.getElementById('upduino31-board');

    return {
        'Tang Nano 20K': tangnano20kBoard,
        'Tang Nano 9K': tangnano9kBoard,
        'Tang Nano 4K': tangnano4kBoard,
        'Tang Nano 1K': tangnano1kBoard,
        'Tang Nano': tangnanoBoard,
        'iCEBreaker': icebreakerBoard,
        'iCEStick': icestickBoard,
        'Orange Crab': orangeCrabBoard,
        'UPduino 3.1': upduinoBoard31
    }
}

const showBoardImage = (boardImages, chosenBoard) => {
    for (const board in boardImages) {
        if (board === chosenBoard) {
            boardImages[board].classList.remove('hide');
        } else if (!boardImages[board].classList.contains('hide')) {
            boardImages[board].classList.add('hide');
        }
    }
}

const recalculateOptions = (row) => {
    const options = [];

    if (row.drive) {
        options.push(`${row.drive} Drive`);
    }
    if (row.pullMode) {
        options.push(`${row.pullMode}`);
    }
    if (row.standard) {
        options.push(`${row.standard}`);
    }
    
    if (row.frequency) {
        options.push(`${row.frequency} MHz`);
    }

    if (row.termination) {
        if (row.termination === 'OFF') {
            options.push('Termination off');
        } else {
            options.push(`${row.termination} Termination`);
        }
    }

    if (row.slewRate) {
        options.push(`${row.slewRate} Slew Rate`);
    }

    if (row.diffResistor) {
        if (row.diffResistor === 'OFF') {
            options.push('Diff Resistor off');
        } else {
            options.push(`${row.diffResistor} Diff Resistor`);
        }
    }

    row.options = options.join(', ');
} 
                    
function main() {
    document.getElementById("back-workbench").addEventListener("click", () => vscode.postMessage({type:"workbench"}));
    const constraintsTable = document.getElementById("constraints-table");
    const boardSelect = document.getElementById("board-select");
    const noConstraintMessage = document.getElementById("no-constraint");
    const editPanel = document.getElementById("edit-window");
    const editPortName = document.getElementById("edit-port-name");
    const frequencyInput = document.getElementById("frequency");
    const editPortLocation = document.getElementById("edit-port-location");
    const removeConstraintBtn = document.getElementById("remove-constraint");
    const addConstraintBtn = document.getElementById("add-constraint");
    const driveSelect = document.getElementById("drive-select");
    const standardSelect = document.getElementById("standard-select");
    const pullModeSelect = document.getElementById("pull-select");
    const slewRateSelect = document.getElementById("slew-select");
    const terminationSelect = document.getElementById("term-select");
    const diffResistorSelect = document.getElementById("diff-resistor-select");
    const standardSelectEcp5 = document.getElementById("standard-select-ecp5");
    const addConstraintTemplateBtn = document.getElementById('add-constraint-templates');
    const showTemplateWindowBtn = document.getElementById('show-templates');
    const popup = document.getElementById('popup-container');
    const cancelPopupBtn = document.getElementById('cancel-templates');
    const templateContainer = document.getElementById('template-options');
    const noConstrainsMsg = document.getElementById('no-constraints-msg');
    const selectPinBtn = document.getElementById('select-pin');
    const pinContainer = document.getElementById('pin-container');
    const cancelBoardPopupBtn = document.getElementById('cancel-board');
    const boardPopup = document.getElementById('board-popup-container');
    const selectPortBtn = document.getElementById('select-port');
    const cancelPortPopupBtn = document.getElementById('cancel-port');
    const portPopup = document.getElementById('port-popup-container');
    const portContainer = document.getElementById('port-container');
    const noPortsMessage = document.getElementById('no-ports');
    const portsLoader = document.getElementById('port-loading');
    const savePortSelection = document.getElementById('save-port-selection');
    const boardImages = getBoardImages();
    const boardHint=document.getElementById('board-selection-hint');
    const pinsWorkspace=document.createElement('div');pinsWorkspace.id='pins-workspace';document.getElementById('editor-container').appendChild(pinsWorkspace);
    pinsWorkspace.append(document.getElementById('table-split'),boardPopup);boardPopup.classList.remove('hide');boardPopup.classList.add('board-inline');cancelBoardPopupBtn.hidden=true;
    const boardHost=document.getElementById('board-scroll'),boardCanvas=document.getElementById('board-container'),boardScale=document.getElementById('board-scale'),boardFit=document.getElementById('board-fit');
    const boardStage=document.createElement('div');boardStage.id='board-stage';boardHost.append(boardStage);boardStage.append(boardCanvas);
    let boardZoom='fit',effectiveScale=1;
    function setBoardZoom(value){const centerX=(boardHost.scrollLeft+boardHost.clientWidth/2)/effectiveScale,centerY=(boardHost.scrollTop+boardHost.clientHeight/2)/effectiveScale;boardZoom=value==='fit'?'fit':Number(value);fitBoard();if(boardZoom!=='fit'){boardHost.scrollLeft=Math.max(0,centerX*effectiveScale-boardHost.clientWidth/2);boardHost.scrollTop=Math.max(0,centerY*effectiveScale-boardHost.clientHeight/2);}else{boardHost.scrollLeft=0;boardHost.scrollTop=0;}}
    boardFit.onclick=()=>setBoardZoom('fit');boardScale.onchange=()=>setBoardZoom(boardScale.value);
    // A long board is shown standing only when that makes it bigger; the user may still keep it flat.
    let boardTurn = vscode.getState?.()?.boardTurn, standing = false;
    const turnButton = document.createElement('button');
    turnButton.type = 'button'; turnButton.id = 'turn-board'; turnButton.hidden = true;
    function fitBoard(){
        const image=Object.values(boardImages).find(image=>!image.classList.contains('hide'));if(!image||!image.naturalWidth)return;
        const height=image.naturalHeight*600/image.naturalWidth, described=Boolean(definition);
        const width=described?boardPopup.clientWidth:boardHost.clientWidth;
        const flat=described?Math.min(width/600,Math.max(280,window.innerHeight*.56)/height):Math.min(1,width/600);
        // Standing needs room beside the photo for the question and the peripheral.
        // Its height is what is left under the heading, so the foot of the board is never cut off.
        const room=described?window.innerHeight-Math.max(0,boardPopup.getBoundingClientRect().top+(window.scrollY||0))-12:0;
        const upright=described?Math.min(room/600,(width-290)/height):0;
        // Described boards have no zoom: the photo always fits whole, with nothing to scroll.
        if(described){boardZoom='fit';}
        const gains=described&&boardZoom==='fit'&&upright>flat*1.1;
        standing=gains&&boardTurn!=='flat';
        effectiveScale=boardZoom!=='fit'?boardZoom:Math.max(.01,standing?upright:flat);
        const shownWidth=(standing?height:600)*effectiveScale, shownHeight=(standing?600:height)*effectiveScale;
        boardCanvas.style.transform=(standing?'translateX('+height*effectiveScale+'px) rotate(90deg) ':'')+'scale('+effectiveScale+')';
        boardCanvas.style.height=height+'px';boardStage.style.width=shownWidth+'px';boardStage.style.height=shownHeight+'px';
        boardHost.style.height=Math.min(described?Infinity:420,shownHeight)+'px';boardHost.style.width=standing?shownWidth+'px':'';
        boardStage.style.marginInline=described?'auto':'';document.getElementById('board-popup').classList.toggle('standing',standing);
        turnButton.hidden=!gains;turnButton.textContent=(standing?'▭ ':'▯ ')+(language==='en'?(standing?'Lay flat':'Stand up'):(standing?'Echar placa':'Parar placa'));
        boardScale.value=String(boardZoom);boardScale.querySelector('[value="fit"]').textContent='Ajustado · '+Math.round(effectiveScale*100)+' %';boardFit.setAttribute('aria-pressed',String(boardZoom==='fit'));
    }
    turnButton.onclick = () => { boardTurn = standing ? 'flat' : 'standing'; vscode.setState?.({ ...vscode.getState?.(), boardTurn }); fitBoard(); };
    window.addEventListener('resize', fitBoard);
    if(globalThis.ResizeObserver){const observer=new ResizeObserver(()=>requestAnimationFrame(fitBoard));observer.observe(boardHost);observer.observe(boardPopup);}
    for(const image of Object.values(boardImages))image.addEventListener('load',fitBoard);
    let isEditable = false;
    let templates = {}
    let pins = {};
    let board = 'Tang Nano 9K';
    let ports = [];
    let assigningRow = null;
    let pendingPin = null;
    let readingPorts = false;
    // Boards described by data: they arrive with the 'init' message.
    let definitions = [], definition, language = 'es', boardPanel;
    const definitionImage = document.createElement('img');
    definitionImage.id = 'registry-board';
    definitionImage.className = 'board-pic hide';
    definitionImage.addEventListener('load', fitBoard);
    const pinPicker = document.createElement('div');
    pinPicker.id = 'pad-port-picker';
    pinPicker.hidden = true;
    const pinLabel = document.createElement('label');
    pinLabel.id = 'pad-port-label';
    const portChoice = document.createElement('select');
    portChoice.id = 'pad-port';
    portChoice.setAttribute('aria-labelledby', pinLabel.id);
    const applyPad = document.createElement('button');
    applyPad.type = 'button';
    applyPad.textContent = 'Asignar';
    const cancelPad = document.createElement('button');
    cancelPad.type = 'button';
    cancelPad.textContent = 'Cancelar';
    pinPicker.append(pinLabel, portChoice, applyPad, cancelPad);
    boardHint.after(pinPicker);

    // Boards described by data list every Top port, with or without a pin.
    let topPorts = [], portsState = 'idle';
    const autoSlot = document.createElement('span'), proposalSlot = document.createElement('div'), portsNote = document.createElement('p');
    autoSlot.id = 'auto-slot'; proposalSlot.id = 'proposal-slot'; portsNote.id = 'ports-note';
    const refreshPorts = document.createElement('button');
    refreshPorts.type = 'button'; refreshPorts.id = 'refresh-ports'; refreshPorts.hidden = true;
    refreshPorts.textContent = '↻'; refreshPorts.title = refreshPorts.ariaLabel = 'Volver a leer los puertos del Top';
    document.getElementById('table-title-section').after(proposalSlot, portsNote);
    refreshPorts.onclick = () => { portsState = 'loading'; requestPorts(); updateConstraintsTable(); };

    const pinsIn = location => String(location || '').split(',').map(value => value.trim()).filter(value => /^\d+$/.test(value));

    /** Each use of each pin, grouped by peripheral; the header only adds the pins nothing else uses. */
    function pinChoices() {
        const choices = [], listed = new Set();
        const peripherals = definition.peripherals.filter(item => item.id !== 'gpio').concat(definition.peripherals.filter(item => item.id === 'gpio'));
        for (const peripheral of peripherals) {
            for (const signal of peripheral.signals) {
                if (peripheral.id === 'gpio' && listed.has(signal.pin)) { continue; }
                listed.add(signal.pin);
                const group = peripheral.name[language];
                choices.push({ pin: signal.pin, group, silk: signal.silk, signal });
                // A differential pair may also be written as two ports, one per pin.
                const halves = pinsIn(signal.pin);
                if (halves.length === 2) { halves.forEach((pin, half) => choices.push({ pin, group, silk: signal.silk + (half ? '−' : '+'), signal })); }
            }
        }
        return choices;
    }

    function pinSelect(name, index, location) {
        const select = document.createElement('select');
        select.className = 'port-pin';
        select.setAttribute('aria-label', 'Pin de ' + name);
        const current = pinsIn(location).join(',');
        select.append(new Option(language === 'en' ? '— no pin —' : '— sin pin —', ''));
        const groups = new Map();
        // A shared pin is shown with the name that fits the port: SCL rather than the segment wired to the same pin.
        const asked = globalThis.FpgaBoards?.match(definition, [name])[0]?.signal?.silk;
        let found = !current, chosen;
        for (const choice of pinChoices()) {
            if (!groups.has(choice.group)) { const group = document.createElement('optgroup'); group.label = choice.group; groups.set(choice.group, group); }
            const owner = pinsIn(choice.pin).map(pin => pinOwner(pin, index ?? -1)).find(Boolean);
            const option = new Option(choice.silk + ' · ' + choice.pin + (owner ? (language === 'en' ? ' (used by ' : ' (usa ') + owner.name + ')' : ''), choice.pin);
            option.disabled = Boolean(owner);
            if (current && choice.pin === current) { found = true; if (!chosen || choice.silk === asked) { chosen = option; } }
            groups.get(choice.group).append(option);
        }
        if (!found) { select.append(new Option('pin ' + current, current)); }
        select.append(...groups.values());
        select.value = current;
        if (chosen) { chosen.selected = true; }
        select.onclick = event => event.stopPropagation();
        select.onchange = () => setRowPin(name, index, select.value);
        return select;
    }

    function removeRow(index) {
        vscode.postMessage({ type: 'edit', editType: 'deletion', rowIndex: index, rowValue: constraintsTable.rowsData[index] });
        constraintsTable.rowsData.splice(index, 1);
        assigningRow = null; editRowIndex = null;
    }

    function setRowPin(name, index, value) {
        if (!isEditable) { return; }
        closePadPicker();
        const choices = pinChoices().filter(choice => choice.pin === value);
        const signal = (choices.find(choice => choice.signal.drive) || choices[0])?.signal;
        const wanted = value.includes(',') ? { standard: signal?.io } : { ...boardPanel?.optionsFor(value) };
        if (!value) {
            if (index !== null) { removeRow(index); }
        } else if (index === null) {
            const row = { name, location: value, options: '', ...(signal?.drive ? { drive: signal.drive } : {}) };
            for (const [field, option] of Object.entries(wanted)) { if (option) { row[field] = option; } }
            recalculateOptions(row);
            editRowIndex = constraintsTable.rowsData.length;
            constraintsTable.rowsData.push(row);
            vscode.postMessage({ type: 'edit', editType: 'addition', rowIndex: editRowIndex, rowValue: row });
        } else {
            // A pull the previous pin asked for does not follow the port to the new one.
            const row = constraintsTable.rowsData[index], previous = boardPanel?.optionsFor(pinsIn(row.location)[0]) || {};
            if (previous.pullMode && row.pullMode === previous.pullMode && !wanted.pullMode) { wanted.pullMode = ''; }
            constraintsTable.rowsData[index] = { ...row, location: value };
            vscode.postMessage({ type: 'edit', editType: 'change', rowIndex: index, field: 'location', newValue: value });
            editRowIndex = index;
            for (const [field, option] of Object.entries(wanted)) { if (option !== undefined) { setOption(index, field, option); } }
        }
        updateConstraintsTable();
        updateEditWindow();
    }

    /** The Top ports in their order, then the rows whose name the Top does not have. */
    function portEntries() {
        const rows = constraintsTable.rowsData, used = new Set();
        const entries = [];
        for (const port of topPorts) {
            const index = rows.findIndex((row, at) => row.name === port && !used.has(at));
            // The negative half of a differential pair is constrained by the positive one.
            const positive = port.replace(/_n(?=(\[\d+\])?$)/i, '_p');
            if (index < 0 && positive !== port && rows.some(row => row.name === positive && pinsIn(row.location).length > 1)) { continue; }
            if (index >= 0) { used.add(index); }
            entries.push({ name: port, index: index < 0 ? null : index, inTop: true });
        }
        rows.forEach((row, index) => { if (!used.has(index)) { entries.push({ name: row.name, index, inTop: !topPorts.length }); } });
        return entries;
    }

    function updatePortsHeader() {
        const described = Boolean(definition);
        editorContainer.classList.toggle('cards-mode', described);
        showTemplateWindowBtn.hidden = described;
        boardFit.hidden = described;
        refreshPorts.hidden = autoSlot.hidden = !described;
        if (cards) { cards.tools.hidden = cards.list.hidden = !described; if (!described) { cards.ask.hidden = true; } }
        portsNote.hidden = !described || portsState === 'ready';
        portsNote.textContent = portsState === 'loading' ? (language === 'en' ? 'Reading the Top ports…' : 'Leyendo los puertos del Top…')
            : portsState === 'failed' ? (language === 'en' ? 'The Top ports could not be read. Check the code and press ↻.' : 'No se pudieron leer los puertos del Top. Revisa el código y pulsa ↻.') : '';
    }

    /** The peripheral a port is wired to; a shared pin goes where the name of the port says. */
    function peripheralOf(name, location) {
        const pin = pinsIn(location).join(','), found = globalThis.FpgaBoards?.match(definition, [name])[0];
        if (found?.signal && pinsIn(found.signal.pin).join(',') === pin) { return found.peripheral; }
        return definition.peripherals.find(item => item.signals.some(signal => pinsIn(signal.pin).join(',') === pin))
            || definition.peripherals.find(item => item.signals.some(signal => pinsIn(location).every(one => pinsIn(signal.pin).includes(one))));
    }

    let chosenPeripheral;
    const cards = globalThis.FpgaCards?.create({
        state: () => ({ definition, language, entries: portEntries(), rows: constraintsTable.rowsData, editable: isEditable, selected: editRowIndex, chosen: chosenPeripheral,
            topPorts: topPorts.length, pinsIn, owner: pinOwner, peripheralOf }),
        pinSelect, assign: setRowPin, addSignal: () => addConstraintBtn.click(),
        choose: id => { chosenPeripheral = id; boardPanel?.highlight(id); cards.render(); },
        select: (index, id) => {
            assigningRow = null; closePadPicker(); editRowIndex = index;
            if (id) { chosenPeripheral = id; boardPanel?.highlight(id); }
            updateEditWindow(); cards.render();
        }
    });
    const editorContainer = document.getElementById('editor-container');
    if (cards) {
        editorContainer.querySelector('h1').append(cards.tools);
        cards.tools.append(turnButton, refreshPorts, autoSlot);
        document.getElementById('table').before(cards.list);
        document.getElementById('board-popup').append(cards.ask);
    }

    function requestPorts() {
        if (readingPorts) { return; }
        readingPorts = true;
        vscode.postMessage({ type: 'getPorts' });
    }

    function closePadPicker() {
        pendingPin = null;
        pinPicker.hidden = true;
        portChoice.replaceChildren();
    }

    function showPortChoices() {
        if (pendingPin === null) { return; }
        pinLabel.textContent = 'Pin ' + pendingPin + ' · puerto del Top';
        portChoice.replaceChildren(new Option(ports.length ? 'Selecciona un puerto…' : 'Sin puertos disponibles', ''));
        for (const port of ports) { portChoice.add(new Option(port, port)); }
        applyPad.disabled = true;
        portChoice.disabled = !ports.length;
        if (ports.length) { portChoice.focus(); }
        else { boardHint.textContent = 'Selecciona un Top o añade el puerto desde la tabla.'; }
    }

    function assignFromRow(index) {
        closePadPicker();
        assigningRow = editRowIndex = index;
        updateTableHighlight();
    }

    applyPad.onclick = () => {
        if (pendingPin === null || !portChoice.value || !isEditable) { return; }
        const name = portChoice.value, pin = pendingPin;
        const index = constraintsTable.rowsData.findIndex(row => row.name === name);
        if (index >= 0) {
            if (!assignPin(index, pin)) { return; }
        } else if (!pinOwner(pin)) {
            const row = { name, location: String(pin), options: '' };
            Object.assign(row, boardPanel?.optionsFor(pin));
            recalculateOptions(row);
            constraintsTable.rowsData.unshift(row);
            vscode.postMessage({ type: 'edit', editType: 'addition', rowIndex: 0, rowValue: row });
            editRowIndex = 0;
        }
        closePadPicker();
        updateConstraintsTable();
        updateEditWindow();
    };
    portChoice.onchange = () => { applyPad.disabled = !portChoice.value; };
    cancelPad.onclick = () => { closePadPicker(); updateEditWindow(); };
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && (pendingPin !== null || assigningRow !== null)) {
            assigningRow = null; closePadPicker(); updateEditWindow();
        }
    });

    constraintsTable.rowsData = [];
    constraintsTable.columnDefinitions = [
        { columnDataKey: "name", title: "SEÑAL" },
        { columnDataKey: "location", title: "PIN" },
        { columnDataKey: "options", title: "CONFIGURACIÓN" },
    ];

    if (constraintsTable.rowsData.length === 0) {
        noConstrainsMsg.classList.remove('hide');
    }

    const updateConstraintsTable = () => {
        updatePortsHeader();
        if (definition && cards) { boardPanel?.refresh(); cards.render(); return; }
        noConstrainsMsg.classList.toggle('hide', constraintsTable.rowsData.length > 0);
        const head=document.createElement('thead'),heading=document.createElement('tr');
        for(const column of constraintsTable.columnDefinitions){const th=document.createElement('th');th.textContent=column.title;heading.append(th);}head.append(heading);
        const body = document.createElement('tbody');
        constraintsTable.rowsData.forEach((data, index) => {
            const row = document.createElement('tr');
            row.classList.toggle('highlight', index === editRowIndex);
            row.dataset.index = index;
            for (const column of constraintsTable.columnDefinitions) {
                const cell = document.createElement('td');
                const field = column.columnDataKey;
                if (isEditable && (field === 'location' || field === 'name')) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'constraint-cell';
                    button.textContent = field === 'location' && data.location === '<Not Selected>' ? 'Asignar pin' : data[field] || '';
                    button.title = 'Elegir pin para ' + data.name;
                    button.onclick = event => {
                        event.stopPropagation();
                        assignFromRow(index);
                        boardPopup.scrollIntoView?.({ block: 'nearest' });
                    };
                    cell.append(button);
                } else { cell.textContent = data[field] || ''; }
                row.append(cell);
            }
            row.onclick = () => { assigningRow = null; closePadPicker(); editRowIndex = index; updateTableHighlight(); };
            body.append(row);
        });
        constraintsTable.replaceChildren(head, body);
        boardPanel?.refresh();
    };

    function pinOwner(pin, except = -1) {
        return constraintsTable.rowsData.find((row, index) => index !== except && String(row.location || '').split(',').some(value => value.trim() === String(pin)));
    }

    function assignPin(index, pin) {
        const row = constraintsTable.rowsData[index];
        if (!row) { return false; }
        const used = pinOwner(pin, index);
        if (used) {
            boardHint.textContent = 'El pin ' + pin + ' ya está asignado a ' + used.name + '.';
            return false;
        }
        if (String(row.location).includes(',')) {
            boardHint.textContent = 'Edita los dos pines de ' + row.name + ' en Opciones de la asignación.';
            return false;
        }
        const location = String(pin);
        if (row.location !== location) {
            constraintsTable.rowsData[index] = { ...row, location };
            vscode.postMessage({ type: 'edit', editType: 'change', rowIndex: index, field: 'location', newValue: location });
        }
        for (const [field, value] of Object.entries(boardPanel?.optionsFor(pin) || {})) { setOption(index, field, value); }
        editRowIndex = index;
        assigningRow = null;
        return true;
    }

    function setOption(index, field, value) {
        const row = constraintsTable.rowsData[index];
        if (!row || row[field] === value) { return; }
        constraintsTable.rowsData[index] = { ...row, [field]: value };
        recalculateOptions(constraintsTable.rowsData[index]);
        vscode.postMessage({ type: 'edit', editType: 'change', rowIndex: index, field, newValue: value });
        updateConstraintsTable();
        updateEditWindow();
    }

    /** Several pins at once: existing rows are changed and the missing ones added. */
    function applyAssignments(items) {
        if (!isEditable) { return; }
        const added = [];
        for (const item of items) {
            const index = constraintsTable.rowsData.findIndex(row => row.name === item.name);
            if (index < 0) {
                const row = { name: item.name, location: item.location, options: '' };
                if (item.standard) { row.standard = item.standard; }
                if (item.drive) { row.drive = item.drive; }
                if (item.pullMode) { row.pullMode = item.pullMode; }
                recalculateOptions(row);
                added.push(row);
                continue;
            }
            for (const [field, value] of [['location', item.location], ['standard', item.standard], ['pullMode', item.pullMode]]) {
                if (!value || constraintsTable.rowsData[index][field] === value) { continue; }
                constraintsTable.rowsData[index] = { ...constraintsTable.rowsData[index], [field]: value };
                vscode.postMessage({ type: 'edit', editType: 'change', rowIndex: index, field, newValue: value });
            }
            recalculateOptions(constraintsTable.rowsData[index]);
        }
        if (added.length) {
            const rowIndex = constraintsTable.rowsData.length;
            constraintsTable.rowsData = [...constraintsTable.rowsData, ...added];
            vscode.postMessage({ type: 'edit', editType: 'template', rowIndex, rowValues: added });
        }
        updateConstraintsTable();
        updateEditWindow();
    }

    function selectPin(pin) {
        if (!isEditable) { return; }
        if (assigningRow !== null) {
            if (assignPin(assigningRow, pin)) { updateConstraintsTable(); updateEditWindow(); }
            return;
        }
        const owner = pinOwner(pin);
        if (owner) {
            closePadPicker();
            editRowIndex = constraintsTable.rowsData.indexOf(owner);
            updateTableHighlight();
            return;
        }
        pendingPin = pin;
        pinPicker.hidden = false;
        pinLabel.textContent = 'Pin ' + pin + ' · puerto del Top';
        portChoice.replaceChildren(new Option('Buscando puertos…', ''));
        portChoice.disabled = applyPad.disabled = true;
        requestPorts();
    }

    const setupBoard = () => {
        definition = definitions.find(item => item.label === board);
        if (definition) {
            TEMPLATES[board] = Object.fromEntries(definition.peripherals.map(item => [item.name[language], item.signals.map(signal => ({
                name: signal.name, location: signal.pin, ...(signal.io ? { standard: signal.io } : {}), ...(signal.drive ? { drive: signal.drive } : {}),
                ...(signal.pull ? { pullMode: signal.pull === 'DOWN' ? 'Pull Down' : 'Pull Up' } : {}) }))]));
        }
        templates = TEMPLATES[board] || {};
        pins = pinLocations[board] || [];
        templateContainer.innerHTML = Object.keys(templates).map((templateName) => {
            return `<p><vscode-checkbox>${templateName}</vscode-checkbox></p>`
        }).join('');
        showBoardImage(boardImages, board);
        definitionImage.classList.toggle('hide', !definition);
        document.querySelector('.pin-key')?.classList.toggle('hide', Boolean(definition));
        pinContainer.innerHTML = '';
        pins.forEach((pin, i) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.id = `pin${i}`;
            button.setAttribute('pinNumber', `${pin.pinNumber}`);
            button.setAttribute('aria-label', `Pin ${pin.pinNumber}`);
            button.setAttribute('title', `Pin ${pin.pinNumber}`);
            button.classList.add('pin-btn');
            button.addEventListener('click', () => selectPin(pin.pinNumber));
            button.style.left = `${pin.x}px`;
            button.style.top = `${pin.y}px`;
            pinContainer.appendChild(button);
        });
        if (definition && !boardPanel) {
            const zones = document.createElement('div');
            zones.id = 'zone-container';
            boardCanvas.insertBefore(definitionImage, pinContainer);
            boardCanvas.append(zones);
            boardImages.registry = definitionImage;
            boardPanel = FpgaBoards.create({
                anchor: boardHost, zones, rows: () => constraintsTable.rowsData, editable: () => isEditable, requestPorts, selectPin,
                apply: applyAssignments, setOption, autoSlot, proposalSlot,
                chosen: id => { chosenPeripheral = id; cards?.touch(id); cards?.list.querySelector('[data-group="' + id + '"]')?.scrollIntoView?.({ block: 'nearest' }); },
                show: view => { definitionImage.src = view.uri; definitionImage.alt = definition.label + ' · ' + view.name[language]; requestAnimationFrame(fitBoard); }
            });
        }
        boardPanel?.setBoard(definition, language);
        updateEditWindow();
        requestAnimationFrame(fitBoard);
    }

    boardSelect.addEventListener('change', () => {
        assigningRow = null; closePadPicker();
        board = boardSelect.value;
        setupBoard();
    });

    selectPinBtn.addEventListener('click', () => {
        if (editRowIndex === null || !isEditable) { return; }
        assignFromRow(editRowIndex);
        boardPopup.scrollIntoView({block:'nearest'});
    });
    cancelBoardPopupBtn.addEventListener('click', () => {
        if (!boardPopup.classList.contains('hide')) {
            boardPopup.classList.add('hide');
        }
    })
    boardPopup.addEventListener('click', (e) => {
        if (e.target === boardPopup && !boardPopup.classList.contains('board-inline')) {
            boardPopup.classList.add('hide');
        }
    });

    selectPortBtn.addEventListener('click', async () => {
        portContainer.innerHTML = '';
        portsLoader.classList.remove('hide');
        if (!noPortsMessage.classList.contains('hide')) {
            noPortsMessage.classList.add('hide');
        }
        if (!portContainer.classList.contains('hide')) {
            portContainer.classList.add('hide');
        }
        ports = [];
        portPopup.classList.remove('hide');
        requestPorts();
    })
    portPopup.addEventListener('click', (e) => {
        if (e.target === portPopup) {
            portPopup.classList.add('hide');
        }
    });
    cancelPortPopupBtn.addEventListener('click', () => {
        if (!portPopup.classList.contains('hide')) {
            portPopup.classList.add('hide');
        }
    })
    savePortSelection.addEventListener('click', () => {
        const radioGroup = document.getElementById('port-radio-group');
        if (!radioGroup || !radioGroup.value || !constraintsTable.rowsData[editRowIndex]) { return; }
        const newName = radioGroup.value;
        constraintsTable.rowsData[editRowIndex] = {
            ...constraintsTable.rowsData[editRowIndex],
            name: newName
        };
        vscode.postMessage({ 
            type: 'edit', 
            editType: 'change',
            rowIndex: editRowIndex,
            field: 'name',
            newValue: constraintsTable.rowsData[editRowIndex].name
        });
        portPopup.classList.add('hide');

        updateEditWindow();
        recalculateOptions(constraintsTable.rowsData[editRowIndex]);
        updateConstraintsTable();
    });

    const updatePortList = () => {
        portContainer.innerHTML = '';
        if (!portsLoader.classList.contains('hide')) {
            portsLoader.classList.add('hide');
        }
        if (ports.length === 0) {
            noPortsMessage.classList.remove('hide');
            if (!portContainer.classList.contains('hide')) {
                portContainer.classList.add('hide');
            }
            return;
        }
        const radioGroup = document.createElement('vscode-radio-group');
        radioGroup.setAttribute('orientation', 'vertical');
        radioGroup.id = 'port-radio-group';
        
        const radioLabel = document.createElement('label');
        radioLabel.setAttribute('slot', 'label');
        radioLabel.innerText = 'Ports Found:'
        radioGroup.appendChild(radioLabel);

        for (const port of ports) {
            const radio = document.createElement('vscode-radio');
            radio.setAttribute('value', port);
            radio.innerText = port;
            const content = radio.innerHTML;
            radio.innerHTML = content.replace(/\<br ?\/?>/g, '');;
            radioGroup.appendChild(radio);
        }
        portContainer.appendChild(radioGroup);
       
        portContainer.classList.remove('hide');
    }

    showTemplateWindowBtn.addEventListener('click', () => {
        const options = templateContainer.querySelectorAll('vscode-checkbox');
        options.forEach((opt) => {
            opt.checked = false;
        });
        popup.classList.remove('hide');
    });
    popup.addEventListener('click', (e) => {
        if (e.target === popup) {
            popup.classList.add('hide');
        }
    });
    cancelPopupBtn.addEventListener('click', () => {
        if (!popup.classList.contains('hide')) {
            popup.classList.add('hide');
        }
    });
    addConstraintTemplateBtn.addEventListener('click', () => {
        const options = templateContainer.querySelectorAll('vscode-checkbox');
        const newTemplates = [];
        options.forEach((option) => {
            const optName = option.innerText.trim();
            if (!templates[optName]) { return; }
            if (option.checked) {
                templates[optName].forEach((newConstraint) => {
                    recalculateOptions(newConstraint);
                    newTemplates.push(newConstraint);
                });   
            }
        });
        if (newTemplates.length > 0) {
            const index = constraintsTable.rowsData.length;
            constraintsTable.rowsData = [
                ...constraintsTable.rowsData,
                ...newTemplates
            ]
            vscode.postMessage({ 
                type: 'edit', 
                editType: 'template',
                rowIndex: index,
                rowValues: newTemplates
            });
            updateConstraintsTable();
        }
        if (!popup.classList.contains('hide')) {
            popup.classList.add('hide');
        }
    });

    let editRowIndex = null;

    const updateEditWindow = () => {
        const active = constraintsTable.rowsData[editRowIndex];
        for (const button of pinContainer.querySelectorAll('.pin-btn')) {
            const owner = pinOwner(button.getAttribute('pinNumber'));
            button.classList.toggle('selected', !!owner && owner === active);
            button.classList.toggle('used', !!owner && owner !== active);
            const label = 'Pin ' + button.getAttribute('pinNumber') + (owner ? ' · ' + owner.name : '');
            button.title = label;
            button.setAttribute('aria-label', label);
        }
        if (pendingPin === null) {
            const target = constraintsTable.rowsData[assigningRow];
            boardHint.textContent = target
                ? 'Selecciona el pin para ' + target.name + '.'
                : 'Selecciona un puerto o un pin libre.';
        }
        if (!active) {
            noConstraintMessage.classList.remove('hide');
            editPanel.classList.add('hide');
            return;
        }
        const data = active;
        editPanel.classList.remove('hide');
        noConstraintMessage.classList.add('hide');

        editPortName.value = data.name;
        editPortLocation.value = data.location === '<Not Selected>' ? '' : data.location;
        const boardType = detectConstraintsType(undefined, undefined, board);
        if (boardType === 'gowin') {
            standardSelectEcp5.parentElement.classList.add('hide');
            slewRateSelect.parentElement.classList.add('hide');
            terminationSelect.parentElement.classList.add('hide');
            diffResistorSelect.parentElement.classList.add('hide');
            frequencyInput.parentElement.classList.add('hide');
            standardSelect.parentElement.classList.remove('hide');
            pullModeSelect.parentElement.classList.remove('hide');
            driveSelect.parentElement.classList.remove('hide');
        } else if (boardType === 'ecp5') {
            standardSelect.parentElement.classList.add('hide');
            standardSelectEcp5.parentElement.classList.remove('hide');
            slewRateSelect.parentElement.classList.remove('hide');
            terminationSelect.parentElement.classList.remove('hide');
            diffResistorSelect.parentElement.classList.remove('hide');
            pullModeSelect.parentElement.classList.remove('hide');
            driveSelect.parentElement.classList.remove('hide');
            frequencyInput.parentElement.classList.remove('hide');
        } else if (boardType === 'ice') {
            standardSelect.parentElement.classList.add('hide');
            standardSelectEcp5.parentElement.classList.add('hide');
            slewRateSelect.parentElement.classList.add('hide');
            terminationSelect.parentElement.classList.add('hide');
            diffResistorSelect.parentElement.classList.add('hide');
            pullModeSelect.parentElement.classList.add('hide');
            driveSelect.parentElement.classList.add('hide');
            frequencyInput.parentElement.classList.remove('hide');
        }

        if (data.drive) {
            driveSelect.value = data.drive;
        } else {
            driveSelect.value = 'Unset';
        }
        if (data.standard) {
            standardSelect.value = data.standard;
            standardSelectEcp5.value = data.standard;
        } else {
            standardSelect.value = 'Unset';
            standardSelectEcp5.value = 'Unset';
        }
        if (data.pullMode) {
            pullModeSelect.value = data.pullMode;
        } else {
            pullModeSelect.value = 'None';
        }

        if (data.slewRate) {
            slewRateSelect.value = data.slewRate;
        } else {
            slewRateSelect.value = 'Unset';
        }

        if (data.termination) {
            terminationSelect.value = data.termination;
        } else {
            terminationSelect.value = 'Unset';
        }

        if (data.diffResistor) {
            diffResistorSelect.value = data.diffResistor;
        } else {
            diffResistorSelect.value = 'Unset';
        }

        if (data.frequency) {
            frequencyInput.value = data.frequency;
        } else {
            frequencyInput.value = '';
        }

    }

    const updateTableHighlight = () => {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
            if (!document.activeElement.id === 'constraints-table') {
                constraintsTable.focus();
            }
            const rows = constraintsTable.querySelectorAll('tbody tr');
            rows.forEach((row) => {
                if (editRowIndex !== null && row.dataset.index === String(editRowIndex)) {
                    if (!row.classList.contains('highlight')) {
                        row.classList.add('highlight');
                    }
                } else {
                    row.classList.remove('highlight')
                }
            });
            updateEditWindow();
        });
        });
    }

    constraintsTable.addEventListener('keydown',event=>{if(!['ArrowUp','ArrowDown'].includes(event.key)||!constraintsTable.rowsData.length)return;event.preventDefault();editRowIndex=Math.max(0,Math.min(constraintsTable.rowsData.length-1,(editRowIndex??0)+(event.key==='ArrowUp'?-1:1)));constraintsTable.querySelectorAll('tbody tr')[editRowIndex]?.querySelector('button')?.focus();updateTableHighlight();});

    addConstraintBtn.addEventListener('click', () => {
        const newRow = {name: `port${constraintsTable.rowsData.length+1}`, location: '<Not Selected>', options: ''};
        constraintsTable.rowsData = [
            newRow,
            ...constraintsTable.rowsData
        ];
        vscode.postMessage({ 
            type: 'edit', 
            editType: 'addition',
            rowIndex: 0,
            rowValue: newRow
        });
        editRowIndex = 0;
        document.getElementById('pin-options').open = true;
        updateConstraintsTable();
        updateTableHighlight();
    });

    removeConstraintBtn.addEventListener('click', () => {
        if (editRowIndex === null || !constraintsTable.rowsData[editRowIndex]) {
            return;
        }

        vscode.postMessage({ 
            type: 'edit', 
            editType: 'deletion',
            rowIndex: editRowIndex,
            rowValue: constraintsTable.rowsData[editRowIndex]    
        });
        
        assigningRow = null;
        constraintsTable.rowsData.splice(editRowIndex, 1);
        if (constraintsTable.rowsData.length === 0) {
            editRowIndex = null;
        } else {
            editRowIndex = Math.max(0,Math.min(constraintsTable.rowsData.length-1, (editRowIndex) || 0));
        }
        updateConstraintsTable();
        updateTableHighlight();
    });

    const changeCallbackForField = (fieldName, defaultVal) => {
        return (e) => {
            if (constraintsTable.rowsData[editRowIndex]) {
                const val = this.value || e.target.value;
                constraintsTable.rowsData[editRowIndex] = {
                    ...constraintsTable.rowsData[editRowIndex],
                    [fieldName]: (!val || ['None', 'Unset'].includes(val)) ? defaultVal : val
                }
                vscode.postMessage({ 
                    type: 'edit', 
                    editType: 'change',
                    rowIndex: editRowIndex,
                    field: fieldName,
                    newValue: constraintsTable.rowsData[editRowIndex][fieldName]
                });
                recalculateOptions(constraintsTable.rowsData[editRowIndex]);
                updateConstraintsTable();
            }
        }
    }

    editPortName.addEventListener('input', changeCallbackForField('name'));
    frequencyInput.addEventListener('input', changeCallbackForField('frequency', ''));
    editPortLocation.addEventListener('input', changeCallbackForField('location', '<Not Selected>'));
    driveSelect.addEventListener('change', changeCallbackForField('drive', '').bind(driveSelect));
    pullModeSelect.addEventListener('change', changeCallbackForField('pullMode', '').bind(pullModeSelect));
    standardSelect.addEventListener('change', changeCallbackForField('standard', '').bind(standardSelect));
    standardSelectEcp5.addEventListener('change', changeCallbackForField('standard', '').bind(standardSelectEcp5));
    slewRateSelect.addEventListener('change', changeCallbackForField('slewRate', '').bind(slewRateSelect));
    terminationSelect.addEventListener('change', changeCallbackForField('termination', '').bind(terminationSelect));
    diffResistorSelect.addEventListener('change', changeCallbackForField('diffResistor', '').bind(diffResistorSelect));

    const setDefaults = async () => {
        constraintsTable.rowsData = [];
        editRowIndex = null;
        updateConstraintsTable();
        updateEditWindow();
    }

    const loadIceFile = async (rows, edits) => {
        const portMap = {};
        const ioRegex = /set_io\s+(([-]+[^\s]+\s+)*)([^\s]+)\s+([^\s]+\s*,?\s*(\d+)?)\s*/;
        const clockRegex = /set_frequency\s+([^\s]+)\s+([^\s]+\s*)\s*/;
        rows.forEach((row) => {
            const ioMatch = ioRegex.exec(row);
            if (ioMatch) {
                if (!portMap[ioMatch[3]]) {
                    portMap[ioMatch[3]] = {name: ioMatch[3]};
                }
                portMap[ioMatch[3]].location = ioMatch[4];
                if (ioMatch[1] && ioMatch[1].trim().length > 0) {
                    const options = ioMatch[1].trim().split(/\s+/);
                    portMap[ioMatch[3]].ice_options = options;
                }
                return;
            }
            const clockMatch = clockRegex.exec(row);
            if (clockMatch) {
                if (!portMap[clockMatch[1]]) {
                    portMap[clockMatch[1]] = {name: clockMatch[1]};
                }
                portMap[clockMatch[1]].frequency = clockMatch[2];
                return;
            }
        });
        return portMap;
    }

    const loadEcp5File = async (rows, edits) => {
        const portMap = {};
        const ioLocRegex = /LOCATE\s+COMP\s+"([^"]+)"\s+SITE\s+"([^"]+)"\s*;/;
        const ioPortRegex = /IOBUF\s+PORT\s+"([^"]+)"\s+(([^=]+=[^\s;]+\s*)+);/;
        const ioFrequencyRegex = /FREQUENCY\s+PORT\s+"([^"]+)"\s+([0-9]+([.][0-9]+)?)\s+([^\s]+)\s*;/;
        rows.forEach((row) => {
            const ioLocMatch = ioLocRegex.exec(row);
            if (ioLocMatch) {
                if (!portMap[ioLocMatch[1]]) {
                    portMap[ioLocMatch[1]] = {name: ioLocMatch[1]};
                }
                portMap[ioLocMatch[1]].location = ioLocMatch[2];
                return;
            }
            const ioPortMatch = ioPortRegex.exec(row);
            if (ioPortMatch) {
                if (!portMap[ioPortMatch[1]]) {
                    portMap[ioPortMatch[1]] = {name: ioPortMatch[1]};
                }
                const options = ioPortMatch[2].trim().split(/\s+/);
                options.forEach((option) => {
                    const parts = option.split('=');
                    if (parts.length === 2) {
                        const key = parts[0].trim();
                        const value = parts[1].trim();
                        if (key === 'IO_TYPE') {
                            portMap[ioPortMatch[1]].standard = value;
                        } else if (key === 'SLEWRATE') {
                            portMap[ioPortMatch[1]].slewRate = value === 'FAST' ? 'Fast' : value === 'SLOW' ? 'Slow' : value;
                        } else if (key === 'TERMINATION') {
                            portMap[ioPortMatch[1]].termination = value;
                        } else if (key === 'PULLMODE') {
                            portMap[ioPortMatch[1]].pullMode = (value === 'DOWN') ? 'Pull Down' : (value === 'UP') ? 'Pull Up' : (value === 'NONE') ? '' : value;
                        } else if (key === 'DRIVE') {
                            const driveMap = {
                                '4': '4ma',
                                '8': '8ma',
                                '12': '12ma',
                                '16': '16ma',
                                '24': '24ma'
                            }
                            const driveOption = driveMap[value];
                            if (driveOption) {
                                portMap[ioPortMatch[1]].drive = driveOption;
                            }
                        } else if (key === 'DIFFRESISTOR') {
                            portMap[ioPortMatch[1]].diffResistor = value;
                        }
                    }
                });
                return;
            }
            const ioFrequencyMatch = ioFrequencyRegex.exec(row);
            if (ioFrequencyMatch) {
                if (!portMap[ioFrequencyMatch[1]]) {
                    portMap[ioFrequencyMatch[1]] = {name: ioFrequencyMatch[1]};
                }
                portMap[ioFrequencyMatch[1]].frequency = ioFrequencyMatch[2];
                return;
            }
        });
        return portMap;
    }

    const loadGowinFile = async (rows, edits) => {
        const portMap = {};
        const ioLocRegex = /IO_LOC\s+"([^"]+)"\s+(\d+\s*,?\s*(\d+)?)\s*;/;
        const ioPortRegex = /IO_PORT\s+"([^"]+)"\s+([^;]+)\s*;/;
        rows.forEach((row) => {
            const ioLocMatch = ioLocRegex.exec(row);
            if (ioLocMatch) {
                if (!portMap[ioLocMatch[1]]) {
                    portMap[ioLocMatch[1]] = {name: ioLocMatch[1]};
                }
                portMap[ioLocMatch[1]].location = ioLocMatch[2];
                return;
            }
            const ioPortMatch = ioPortRegex.exec(row);
            if (ioPortMatch) {
                if (!portMap[ioPortMatch[1]]) {
                    portMap[ioPortMatch[1]] = {name: ioPortMatch[1]};
                }
                const options = ioPortMatch[2].split(' ').filter((opt) => !!opt);
                options.forEach((opt) => {
                    const keyVal = opt.split('=');
                    if (keyVal.length !== 2) {
                        return;
                    }
                    const optKey = keyVal[0].trim();
                    const optVal = keyVal[1].trim();
                    if (optKey === 'IO_TYPE') {
                        portMap[ioPortMatch[1]].standard = optVal;
                    } else if (optKey === 'PULL_MODE') {
                        portMap[ioPortMatch[1]].pullMode = (optVal === 'DOWN') ? 'Pull Down' : (optVal === 'UP') ? 'Pull Up' : (optVal === 'NONE') ? '' : optVal;
                    } else if (optKey === 'DRIVE') {
                        const driveMap = {
                            '4': '4ma',
                            '8': '8ma',
                            '12': '12ma',
                            '16': '16ma',
                            '24': '24ma'
                        }
                        const driveOption = driveMap[optVal];
                        portMap[ioPortMatch[1]].drive = driveOption ? driveOption : optVal;
                    }
                });
                return;
            }
        })
        return portMap;
    }

    const detectConstraintsType = (uri, rows, board) => {
        if (board) {
            if (board.startsWith('Tang Nano') || definitions.some(item => item.label === board && item.family === 'gowin')) {
                return 'gowin';
            }
            if (['Orange Crab'].includes(board)) {
                return 'ecp5';
            }
            if (['iCEBreaker', 'iCEStick', 'UPduino 3.1'].includes(board)) {
                return 'ice';
            }
        }
        if (rows) {
            if (rows.some((row) => row.trim().startsWith('set_io'))) {
                return 'ice';
            }
            if (rows.some((row) => row.trim().startsWith('IO_PORT'))) {
                return 'gowin';
            }
            if (rows.some((row) => row.trim().startsWith('IOBUF'))) {
                return 'ecp5';
            }
        }

        if (uri) {
            if (uri.endsWith('.cst')) {
                return 'gowin';
            }
            if (uri.endsWith('.pcf')) {
                return 'ice';
            }
            if (uri.endsWith('.lpf')) {
                return 'ecp5';
            }
        }
        return 'gowin';
    }


    const loadFile = async (body, edits, uri) => {
        const decoder = new TextDecoder();
        const text = body ? decoder.decode(body) : '';
        const rows = text.split('\n');

        const constraintsType = detectConstraintsType(uri, rows);
        let portMap = {}
        if (constraintsType === 'gowin') {
            portMap = await loadGowinFile(rows, edits);
        } else if (constraintsType === 'ice') {
            portMap = await loadIceFile(rows, edits);
        } else if (constraintsType === 'ecp5') {
            portMap = await loadEcp5File(rows, edits);
        }
        
        const constraintsToAdd = Object.values(portMap);
        constraintsToAdd.forEach((constraintRow) => {
            recalculateOptions(constraintRow);
        })
        if (body) {
        constraintsTable.rowsData = constraintsToAdd;
        }
        edits.forEach((edit) => {
            handleEdit(edit);
        })
        updateConstraintsTable();
        updateEditWindow();
    }

    const convertToGowinConstraintsText = (constraints, fileRows) => {
        constraints.forEach((constraint) => {
            if (constraint.location && constraint.location !== '<Not Selected>') {
                fileRows.push(`IO_LOC  "${constraint.name}" ${constraint.location};`);
            }
            const constraintOptions = [];
            if (constraint.drive) {
                const driveMap = {
                    '4ma': '4',
                    '8ma': '8',
                    '12ma': '12',
                    '16ma': '16',
                    '24ma': '24'
                }
                const driveOption = driveMap[constraint.drive];
                constraintOptions.push(`DRIVE=${driveOption ? driveOption : constraint.drive}`);
            }
            if (constraint.standard) {
                constraintOptions.push(`IO_TYPE=${constraint.standard}`);
            }
            if (constraint.pullMode) {
                if (constraint.pullMode === 'Pull Up') {
                    constraintOptions.push('PULL_MODE=UP');
                } else if (constraint.pullMode === 'Pull Down') {
                    constraintOptions.push('PULL_MODE=DOWN');
                } else {
                    constraintOptions.push(`PULL_MODE=${constraint.pullMode}`);
                }
            }
            if (constraintOptions.length > 0) {
                fileRows.push(`IO_PORT "${constraint.name}" ${constraintOptions.join(' ')};`);
            }
            fileRows.push('');
        });
    }

    const convertToEcp5ConstraintsText = (constraints, fileRows) => {
        constraints.forEach((constraint) => {
            if (constraint.location && constraint.location !== '<Not Selected>') {
                fileRows.push(`LOCATE COMP "${constraint.name}" SITE "${constraint.location}";`);
            }
            const constraintOptions = [];
            if (constraint.slewRate && ['Fast', 'Slow'].includes(constraint.slewRate)) {
                constraintOptions.push(`SLEWRATE=${constraint.slewRate === 'Fast' ? 'FAST' : 'SLOW'}`);
            }
            if (constraint.drive) {
                const driveMap = {
                    '4ma': '4',
                    '8ma': '8',
                    '12ma': '12',
                    '16ma': '16',
                    '24ma': '24'
                }
                const driveOption = driveMap[constraint.drive];
                constraintOptions.push(`DRIVE=${driveOption ? driveOption : constraint.drive}`);
            }
            if (constraint.termination) {
                constraintOptions.push(`TERMINATION=${constraint.termination}`);
            }
            if (constraint.standard) {
                constraintOptions.push(`IO_TYPE=${constraint.standard}`);
            }
            if (constraint.pullMode) {
                if (constraint.pullMode === 'Pull Up') {
                    constraintOptions.push('PULLMODE=UP');
                } else if (constraint.pullMode === 'Pull Down') {
                    constraintOptions.push('PULLMODE=DOWN');
                }
            }
            if (constraint.diffResistor) {
                constraintOptions.push(`DIFFRESISTOR=${constraint.diffResistor}`);
            }
            if (constraintOptions.length > 0) {
                fileRows.push(`IOBUF PORT "${constraint.name}" ${constraintOptions.join(' ')};`);
            }
            if (constraint.frequency) {
                fileRows.push(`FREQUENCY PORT "${constraint.name}" ${constraint.frequency} MHz;`);
            }
            fileRows.push('');
        });
    }

    const convertToIceConstraintsText = (constraints, fileRows) => {
        constraints.forEach((constraint) => {
            if (constraint.location && constraint.location !== '<Not Selected>') {
                let constraintOptions = '';
                if (constraint.ice_options) {
                    constraintOptions = `${constraint.ice_options} `;
                }
                fileRows.push(`set_io ${constraintOptions}${constraint.name} ${constraint.location}`);
                if (constraint.frequency) {
                    fileRows.push(`set_frequency ${constraint.name} ${constraint.frequency}`);
                }
                fileRows.push('');
            }
        });
    }

    const convertToConstraintsText = async (uri) => {
        const constraints = constraintsTable.rowsData;
        let fileRows = [];
        const constraintsType = detectConstraintsType(uri, undefined, board);
        if (constraintsType === 'gowin') {
            convertToGowinConstraintsText(constraints, fileRows);
        } else if (constraintsType === 'ice') {
            convertToIceConstraintsText(constraints, fileRows);
        } else if (constraintsType === 'ecp5') {
            convertToEcp5ConstraintsText(constraints, fileRows);
        }
        return fileRows.join('\n');
    }

    const handleEdit = (edit) => {
        if (edit.editType === 'change') {
            constraintsTable.rowsData[edit.rowIndex][edit.field] = edit.newValue;
            recalculateOptions(constraintsTable.rowsData[edit.rowIndex]);
        } else if (edit.editType === 'deletion') {
            constraintsTable.rowsData.splice(edit.rowIndex, 1);
        } else if (edit.editType === 'addition') {
            const row = edit.rowValue;
            recalculateOptions(row);
            constraintsTable.rowsData.splice(edit.rowIndex, 0, row);
        } else if (edit.editType === 'template') {
            const rows = edit.rowValues;
            rows.forEach(recalculateOptions);
            constraintsTable.rowsData.splice(edit.rowIndex, 0, ...rows);
        }
    };
    // Handle messages from the extension
	window.addEventListener('message', async e => {
		const { type, body, requestId } = e.data;
		switch (type) {
			case 'init':
				{
                    isEditable = body.editable;boardSelect.disabled=Boolean(body.boardLocked);boardSelect.hidden=Boolean(body.boardLocked);document.getElementById('board-name').hidden=!body.boardLocked;boardSelect.title=body.boardLocked?'Placa definida en el proyecto':'Vista de placa';
                    const reverseBoardMap = {
                        'tangnano9k': 'Tang Nano 9K',
                        'tangnano4k': 'Tang Nano 4K',
                        'tangnano1k': 'Tang Nano 1K',
                        'tangnano': 'Tang Nano',
                        'tangnano20k': 'Tang Nano 20K',
                        'orangeCrab': 'Orange Crab',
                        'icebreaker': 'iCEBreaker',
                        'icestick': 'iCEStick',
                        'upduino31': 'UPduino 3.1'
                    }
                    definitions = body.definitions || [];
                    language = body.language === 'en' ? 'en' : 'es';
                    for (const item of definitions) {
                        reverseBoardMap[item.id] = item.label;
                        if (!Array.from(boardSelect.children).some(option => option.textContent.trim() === item.label)) {
                            const option = document.createElement('vscode-option');
                            option.textContent = item.label;
                            boardSelect.append(option);
                        }
                    }
                    const boardName = reverseBoardMap[body.board] || 'Tang Nano 9K';document.getElementById('board-name').textContent=boardName;
                    board = boardSelect.value = boardName;
                    setupBoard();
					if (body.untitled) {
						await setDefaults();
						return;
					} else {
						// Load the initial image into the canvas.
						await loadFile(body.value, [], body.uri);
						if (definition) { portsState = 'loading'; updateConstraintsTable(); requestPorts(); }
						return;
					}
				}
			case 'update':
				{
                    await loadFile(body.content, body.edits, body.uri)
					return;
				}
            case 'portResponse':
                {
                    readingPorts = false;
                    ports = Array.isArray(body.ports) ? body.ports : [];
                    portsState = ports.length ? 'ready' : 'failed';
                    topPorts = ports;
                    if (definition) { updateConstraintsTable(); }
                    updatePortList();
                    showPortChoices();
                    boardPanel?.ports(ports);
                    return;
                }
			case 'getFileData':
				{
					const constraintsData = await convertToConstraintsText(body.uri);
                    let utf8Encode = new TextEncoder();
                    vscode.postMessage({ type: 'response', requestId, body: utf8Encode.encode(constraintsData) });
					return;
				}
		}
	});

    
    setupBoard();
	// Signal to VS Code that the webview is initialized.
	vscode.postMessage({ type: 'ready' });
}
