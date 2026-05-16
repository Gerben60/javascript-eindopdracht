// js/app.js

// Globale variabelen
const ingredients = {}; // Object om alle Ingredient instanties bij te houden, met ID als sleutel
const pots = {};      // Object om alle Pot instanties bij te houden, met ID als sleutel
const mixingHalls = {}; // Object om MixingHall instanties bij te houden (voor toekomstige uitbreiding)
const mixingMachines = {}; // Object om MixingMachine instanties bij te houden, met ID als sleutel

let currentHallId = 'mixingHall1'; // Houdt bij welke hal actief is
let selectedPaletteColor = null; // Slaat de geselecteerde kleur op voor de kleurentest (CSS string bijv. "rgb(255,0,0)")
let selectedPalettePotElement = null; // Slaat het geselecteerde pot-element op


// HSLToRGB en RGBToHSL zijn afkomstig van js/utils/colorConverter.js en zijn globaal beschikbaar.
// Ingredient en Pot klassen zijn afkomstig van js/components/*.js

/**
 * Klasse voor een Mengmachine.
 * Elke machine heeft een eigen DOM-element, mengsnelheid en mengtijd.
 */
class MixingMachine {
    /**
     * @param {string} id - Unieke ID voor de machine.
     * @param {string} hallId - De ID van de hal waarin deze machine zich bevindt.
     * @param {number} [defaultMixingSpeed=1] - Standaard mengsnelheid van de machine (1-5).
     * @param {number} [defaultMixingTime=5000] - Standaard mengtijd van de machine in ms.
     */
    constructor(id, hallId, defaultMixingSpeed = 1, defaultMixingTime = 5000) {
        this.id = id;
        this.hallId = hallId;
        this.mixingSpeed = defaultMixingSpeed; // De snelheid van de machine zelf
        this.mixingTime = defaultMixingTime;   // De tijd van de machine zelf
        this.currentPot = null; // De pot die momenteel in de machine zit
        this.isBusy = false;    // Status: is de machine bezig?
        this.element = this.createElement(); // Het DOM-element van de machine
    }

    /**
     * Genereert het HTML-element voor de mengmachine.
     * @returns {HTMLElement} Het DOM-element van de mengmachine.
     */
    createElement() {
        const machineDiv = document.createElement('div');
        machineDiv.classList.add('mixing-machine');
        machineDiv.dataset.machineId = this.id; // Gebruik data-attribuut voor de ID
        machineDiv.setAttribute('data-hall-id', this.hallId);

        const machineNumber = this.id.split('-')[2] || 'N/A'; // Haal nummer uit de ID
        
        machineDiv.innerHTML = `
            <h3>Mengmachine #${machineNumber}</h3>
            <p>Snelheid: <span class="machine-speed">${this.mixingSpeed}</span>, Tijd: <span class="machine-time">${this.mixingTime / 1000}s</span></p>
            <div class="mixing-zone">
                <p class="status-message">Sleep een pot hierheen</p>
                <div class="loading-bar-container">
                    <div class="loading-bar"></div>
                </div>
            </div>
        `;

        // Voeg drop-zone event listeners toe aan de 'mixing-zone' binnen de machine
        const mixingZone = machineDiv.querySelector('.mixing-zone');
        mixingZone.addEventListener('dragover', (e) => this.allowDrop(e));
        mixingZone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        mixingZone.addEventListener('drop', (e) => this.handleDrop(e));

        return machineDiv;
    }

    /**
     * Voorkomt standaard gedrag bij dragover en voegt visuele feedback toe.
     * @param {DragEvent} e
     */
    allowDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.add('drag-over-station'); // 'e.currentTarget' is de mixing-zone
    }

    /**
     * Verwijdert visuele feedback bij dragleave.
     * @param {DragEvent} e
     */
    handleDragLeave(e) {
        e.currentTarget.classList.remove('drag-over-station');
    }

    /**
     * Afhandeling van een drop-gebeurtenis op de mengmachine.
     * @param {DragEvent} e
     */
    handleDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('drag-over-station');

        const potId = e.dataTransfer.getData('text/plain');
        const potToMix = pots[potId]; // Haal de pot instantie op via globale 'pots' object

        if (!potToMix || !potToMix.element) {
            console.warn('Geen geldige pot gevonden voor drop-actie op mengmachine.');
            return;
        }

        // Validatie voor drop op mengmachine
        if (this.isBusy) {
            displayNonBlockingMessage('Deze machine is al bezet!', 'warning');
            console.warn(`Mengmachine ${this.id} is al bezet.`);
            return;
        }
        if (potToMix.ingredients.length < 2) {
            displayNonBlockingMessage('Een pot moet minimaal 2 ingrediënten bevatten om te kunnen mengen!', 'warning');
            console.warn(`Pot ${potToMix.id} heeft ${potToMix.ingredients.length} ingrediënten, minimaal 2 nodig om te mengen.`);
            return;
        }
        if (potToMix.isMixed) {
            displayNonBlockingMessage('Deze pot is al gemixt!', 'warning');
            console.warn(`Pot ${potToMix.id} is al gemixt.`);
            return;
        }
        // Extra check: pot mag niet al bezig zijn met mengen in een andere machine
        if (potToMix.element.classList.contains('mixing')) {
            displayNonBlockingMessage('Deze pot wordt al gemixt!', 'warning');
            console.warn(`Pot ${potToMix.id} wordt al gemixt.`);
            return;
        }


        // Verwijder de pot van zijn huidige plaats (potShelf of ander mengstation)
        if (potToMix.element.parentNode) {
            potToMix.element.parentNode.removeChild(potToMix.element);
        }

        // Voeg de pot toe aan deze mengmachine's mixing-zone
        this.element.querySelector('.mixing-zone').appendChild(potToMix.element);

        this.currentPot = potToMix;
        this.isBusy = true; // Markeer machine als bezig

        // Start het mengen!
        this.startMixingProcess(potToMix);
        console.log(`Pot ${potId} succesvol gedropt op mengmachine ${this.id}.`);
    }

    /**
     * Start het visuele mengproces voor een gegeven pot.
     * @param {Pot} pot De Pot instantie die gemixt moet worden.
     */
    startMixingProcess(pot) {
        pot.isMixed = false; // Reset mixed status bij start (moet al false zijn door validatie)
        const statusMessage = this.element.querySelector('.status-message');
        const loadingBar = this.element.querySelector('.loading-bar');
        const loadingBarContainer = this.element.querySelector('.loading-bar-container');

        // Bepaal de effectieve mengtijd
        // Hoogste minMixingTime van ingrediënten, gedeeld door de snelheid van de machine.
        const potMixingTime = pot.calculateMixingTime(); // Komt van de Pot klasse
        const effectiveMixingTime = potMixingTime / this.mixingSpeed; // Gebruik machine's snelheid

        statusMessage.textContent = `Bezig met mengen... (${(effectiveMixingTime / 1000).toFixed(1)}s)`;
        loadingBarContainer.style.display = 'block'; // Toon de laadbalk
        loadingBar.style.width = '0%'; // Reset de laadbalk

        // Disable drag van de pot terwijl deze mixt
        pot.element.draggable = false;
        pot.element.classList.add('mixing'); // Visuele indicatie dat de pot mixt

        let startTime = null;
        const animateMixing = (currentTime) => {
            if (!startTime) startTime = currentTime;
            const elapsedTime = currentTime - startTime;
            const progress = Math.min(elapsedTime / effectiveMixingTime, 1);
            loadingBar.style.width = `${progress * 100}%`;

            if (progress < 1) {
                requestAnimationFrame(animateMixing);
            } else {
                // Mengproces voltooid
                statusMessage.textContent = 'Gemixt!';
                loadingBarContainer.style.display = 'none'; // Verberg laadbalk

                // Bereken de nieuwe kleur
                pot.mixedColor = pot.calculateMixedColor(); // Gebruik de methode van de Pot klasse
                pot.isMixed = true; // Update status van de pot

                pot.element.classList.remove('mixing'); // Verwijder mixing class
                pot.element.classList.add('mixed'); // Voeg mixed class toe
                pot.element.draggable = false; // Zorg ervoor dat de pot niet meer gesleept kan worden

                console.log(`Pot ${pot.id} succesvol gemixt. Nieuwe kleur: ${pot.mixedColor}`);

                // --- Verplaats de gemixte pot naar de mixedPotShelf ---
                const mixedPotShelf = document.getElementById('mixedPotShelf');
                if (mixedPotShelf) {
                    if (pot.element.parentNode) {
                        pot.element.parentNode.removeChild(pot.element); // Verwijder uit de mengmachine
                    }
                    mixedPotShelf.appendChild(pot.element); // Voeg toe aan de mixed pot shelf
                    console.log(`Pot ${pot.id} verplaatst naar gemixte potten plank.`);

                    // --- NU DE VISUELE UPDATES UITVOEREN NADAT DE POT IS VERPLAATST ---
                    // Pas de visuele weergave van de pot aan (kleur, label, etc.)
                    pot.element.querySelector('.pot-body').style.backgroundColor = pot.mixedColor;
                    pot.element.querySelector('.pot-contents').innerHTML = ''; // Leeg de individuele ingrediënten thumbnails
                    pot.element.querySelector('.pot-label').textContent = 'Gemixt Pot'; // Update label

                } else {
                    console.error('Mixed pot shelf niet gevonden!');
                }

                // Reset de mengmachine
                this.currentPot = null;
                this.isBusy = false;
                statusMessage.textContent = 'Sleep een pot hierheen'; // Reset status van deze specifieke machine
            }
        };
        requestAnimationFrame(animateMixing);
    }
}


document.addEventListener('DOMContentLoaded', () => {
    const appContainer = document.getElementById('app-container');

    // --- Titel van de applicatie ---
    const appTitle = document.createElement('h1');
    appTitle.textContent = 'Future Color Mengsimulator';
    appContainer.appendChild(appTitle);

    // --- Sectie: Nieuw Ingrediënt Aanmaken ---
    const controlsSection = document.createElement('div');
    controlsSection.classList.add('controls-section');
    controlsSection.innerHTML = `<h2>Nieuw Ingrediënt Aanmaken</h2>`;

    // Minimale Mengtijd input
    const minMixingTimeGroup = document.createElement('div');
    minMixingTimeGroup.classList.add('input-group');
    minMixingTimeGroup.innerHTML = `
        <label for="minMixingTime">Minimale Mengtijd (ms):</label>
        <input type="number" id="minMixingTime" value="1000" min="100" step="100">
    `;
    controlsSection.appendChild(minMixingTimeGroup);

    // Mengsnelheid input
    const mixingSpeedGroup = document.createElement('div');
    mixingSpeedGroup.classList.add('input-group');
    mixingSpeedGroup.innerHTML = `
        <label for="mixingSpeed">Mengsnelheid (1-5):</label>
        <input type="number" id="mixingSpeed" value="1" min="1" max="5">
    `;
    controlsSection.appendChild(mixingSpeedGroup);

    // Kleur input groep
    const colorInputGroup = document.createElement('div');
    colorInputGroup.classList.add('color-input-group');
    colorInputGroup.innerHTML = `
        <h3>Kleur</h3>
        <div class="color-type-selector">
            <input type="radio" id="colorTypeRGB" name="colorType" value="rgb" checked>
            <label for="colorTypeRGB">RGB</label>
            <input type="radio" id="colorTypeHSL" name="colorType" value="hsl">
            <label for="colorTypeHSL">HSL</label>
        </div>
        <div id="rgbInputs" class="color-inputs">
            <label for="colorR">R:</label><input type="number" id="colorR" value="0" min="0" max="255">
            <label for="colorG">G:</label><input type="number" id="colorG" value="0" min="0" max="255">
            <label for="colorB">B:</label><input type="number" id="colorB" value="0" min="0" max="255">
        </div>
        <div id="hslInputs" class="color-inputs" style="display: none;">
            <label for="colorH">H (0-360):</label><input type="number" id="colorH" value="0" min="0" max="360">
            <label for="colorS">S (0-100%):</label><input type="number" id="colorS" value="100" min="0" max="100">
            <label for="colorL">L (0-100%):</label><input type="number" id="colorL" value="50" min="0" max="100">
        </div>
    `;
    controlsSection.appendChild(colorInputGroup);

    // Structuur input
    const structureGroup = document.createElement('div');
    structureGroup.classList.add('input-group');
    structureGroup.innerHTML = `
        <label for="structure">Structuur:</label>
        <select id="structure">
            <option value="glad">Glad</option>
            <option value="korrelig">Korrelig</option>
            <option value="grof korrelig">Grof Korrelig</option>
            <option value="slijmerig">Slijmerig</option>
        </select>
    `;
    controlsSection.appendChild(structureGroup);

    // Knop: Maak Ingrediënt Aan
    const createIngredientBtn = document.createElement('button');
    createIngredientBtn.id = 'createIngredientBtn';
    createIngredientBtn.textContent = 'Maak Ingrediënt Aan';
    controlsSection.appendChild(createIngredientBtn);

    appContainer.appendChild(controlsSection);

    // Horizontale lijn
    appContainer.appendChild(document.createElement('hr'));

    // --- Sectie: Beschikbare Ingrediënten ---
    const ingredientShelfSection = document.createElement('div');
    ingredientShelfSection.classList.add('ingredient-shelf-section');
    ingredientShelfSection.innerHTML = `<h2>Beschikbare Ingrediënten</h2>`;

    const ingredientShelf = document.createElement('div');
    ingredientShelf.id = 'ingredientShelf';
    ingredientShelf.classList.add('ingredient-shelf');
    ingredientShelfSection.appendChild(ingredientShelf);

    appContainer.appendChild(ingredientShelfSection);

    // Horizontale lijn
    appContainer.appendChild(document.createElement('hr'));


    // --- Sectie: Beschikbare Potten ---
    const potShelfSection = document.createElement('div');
    potShelfSection.classList.add('pot-shelf-section');
    potShelfSection.innerHTML = `<h2>Beschikbare Potten</h2>`;

    const createPotBtn = document.createElement('button');
    createPotBtn.id = 'createPotBtn';
    createPotBtn.textContent = 'Maak Pot Aan';
    potShelfSection.appendChild(createPotBtn);

    const potShelf = document.createElement('div');
    potShelf.id = 'potShelf';
    potShelf.classList.add('pot-shelf');
    potShelfSection.appendChild(potShelf);

    appContainer.appendChild(potShelfSection);

    // Horizontale lijn
    appContainer.appendChild(document.createElement('hr'));

    // --- Sectie: Mengstations (wordt nu "Hallen") ---
    const hallsSection = document.createElement('div');
    hallsSection.classList.add('halls-section');
    hallsSection.innerHTML = `<h2>Mengen</h2>`;
    appContainer.appendChild(hallsSection);

    const hallSelector = document.createElement('div');
    hallSelector.id = 'hall-selector';
    hallsSection.appendChild(hallSelector);

    const showHall1Btn = document.createElement('button');
    showHall1Btn.id = 'showHall1Btn';
    showHall1Btn.textContent = 'Hal 1';
    hallSelector.appendChild(showHall1Btn);

    const showHall2Btn = document.createElement('button');
    showHall2Btn.id = 'showHall2Btn';
    showHall2Btn.textContent = 'Hal 2';
    hallSelector.appendChild(showHall2Btn);

    const mixingHallsContainer = document.createElement('div');
    mixingHallsContainer.id = 'mixing-halls-container';
    hallsSection.appendChild(mixingHallsContainer);


    // --- Hal 1 aanmaken ---
    const mixingHall1 = document.createElement('div');
    mixingHall1.classList.add('mixing-hall');
    mixingHall1.id = 'mixingHall1';
    mixingHall1.innerHTML = `<h3>Hal 1</h3>`;
    mixingHallsContainer.appendChild(mixingHall1);

    const machineShelf1 = document.createElement('div');
    machineShelf1.classList.add('machine-shelf');
    machineShelf1.id = 'machineShelf1'; // Uniek ID voor elke hal's plank
    mixingHall1.appendChild(machineShelf1);

    const createMachineBtn1 = document.createElement('button');
    createMachineBtn1.id = 'createMachineBtn1';
    createMachineBtn1.textContent = 'Maak Mengmachine Aan in Hal 1';
    createMachineBtn1.dataset.hallId = 'mixingHall1'; // Geef de hal ID mee
    mixingHall1.appendChild(createMachineBtn1);


    // --- Hal 2 aanmaken ---
    const mixingHall2 = document.createElement('div');
    mixingHall2.classList.add('mixing-hall');
    mixingHall2.id = 'mixingHall2';
    mixingHall2.style.display = 'none'; // Standaard verborgen
    mixingHall2.innerHTML = `<h3>Hal 2</h3>`;
    mixingHallsContainer.appendChild(mixingHall2);

    const machineShelf2 = document.createElement('div');
    machineShelf2.classList.add('machine-shelf');
    machineShelf2.id = 'machineShelf2'; // Uniek ID voor elke hal's plank
    mixingHall2.appendChild(machineShelf2);

    const createMachineBtn2 = document.createElement('button');
    createMachineBtn2.id = 'createMachineBtn2';
    createMachineBtn2.textContent = 'Maak Mengmachine Aan in Hal 2';
    createMachineBtn2.dataset.hallId = 'mixingHall2'; // Geef de hal ID mee
    mixingHall2.appendChild(createMachineBtn2);


    // Horizontale lijn
    appContainer.appendChild(document.createElement('hr'));

    // --- Sectie: Gemixte Potten Plank ---
    const mixedPotShelfSection = document.createElement('div');
    mixedPotShelfSection.classList.add('mixed-pot-shelf-section');
    mixedPotShelfSection.innerHTML = `<h2>Gemixt Resultaat</h2>`; // Of "Gemixt Verf Kast"
    appContainer.appendChild(mixedPotShelfSection);

    const mixedPotShelf = document.createElement('div');
    mixedPotShelf.id = 'mixedPotShelf';
    mixedPotShelf.classList.add('pot-shelf'); // Hergebruik de pot-shelf klasse voor styling
    mixedPotShelfSection.appendChild(mixedPotShelf);


    // Horizontale lijn
    appContainer.appendChild(document.createElement('hr'));

    // --- Sectie: Kleurentest Pagina ---
    const colorTestPageSection = document.createElement('div');
    colorTestPageSection.classList.add('color-test-section');
    colorTestPageSection.innerHTML = `<h2>Kleurentest Pagina</h2>
        <p>Klik op een gemixte pot om een kleur te selecteren. Klik dan op een vierkantje hieronder om het te vullen.
           Klik op een gekleurd vierkantje om triadische kleuren te zien.</p>
        <button id="resetPaletteBtn">Wis Geselecteerde Kleur</button>
    `;
    appContainer.appendChild(colorTestPageSection);

    const testGrid = document.createElement('div');
    testGrid.id = 'testGrid';
    testGrid.classList.add('test-grid');
    colorTestPageSection.appendChild(testGrid);

    // Genereer het 6x4 grid
    const numRows = 4;
    const numCols = 6;
    for (let r = 0; r < numRows; r++) {
        for (let c = 0; c < numCols; c++) {
            const gridSquare = document.createElement('div');
            gridSquare.classList.add('grid-square');
            gridSquare.dataset.row = r;
            gridSquare.dataset.col = c;
            gridSquare.addEventListener('click', handleGridSquareClick);
            testGrid.appendChild(gridSquare);
        }
    }

    const resetPaletteBtn = document.getElementById('resetPaletteBtn'); // Must get reference AFTER element is added to DOM
    resetPaletteBtn.addEventListener('click', resetPaletteSelection);


    // --- Korte verwijzingen naar DOM-elementen na aanmaak (belangrijk: na appendChild) ---
    const minMixingTimeInput = document.getElementById('minMixingTime');
    const mixingSpeedInput = document.getElementById('mixingSpeed');
    const colorTypeRGB = document.getElementById('colorTypeRGB');
    const colorTypeHSL = document.getElementById('colorTypeHSL');
    const rgbInputs = document.getElementById('rgbInputs');
    const hslInputs = document.getElementById('hslInputs');
    const colorRInput = document.getElementById('colorR');
    const colorGInput = document.getElementById('colorG');
    const colorBInput = document.getElementById('colorB');
    const colorHInput = document.getElementById('colorH');
    const colorSInput = document.getElementById('colorS');
    const colorLInput = document.getElementById('colorL');
    const structureSelect = document.getElementById('structure');


    // --- Event listeners voor het wisselen van hallen ---
    showHall1Btn.addEventListener('click', () => {
        mixingHall1.style.display = 'block';
        mixingHall2.style.display = 'none';
        currentHallId = 'mixingHall1';
        showHall1Btn.classList.add('active'); // Optioneel: visuele indicatie actieve hal
        showHall2Btn.classList.remove('active');
        console.log('Geschakeld naar Hal 1');
    });

    showHall2Btn.addEventListener('click', () => {
        mixingHall1.style.display = 'none';
        mixingHall2.style.display = 'block';
        currentHallId = 'mixingHall2';
        showHall2Btn.classList.add('active');
        showHall1Btn.classList.remove('active');
        console.log('Geschakeld naar Hal 2');
    });

    // Standaard Hal 1 actief maken bij het laden
    showHall1Btn.click();


    // --- Event listener voor het aanmaken van ingrediënten ---
    createIngredientBtn.addEventListener('click', () => {
        const minMixingTime = parseInt(minMixingTimeInput.value);
        const mixingSpeed = parseInt(mixingSpeedInput.value);
        const structure = structureSelect.value;

        let color = {};
        if (colorTypeRGB.checked) {
            color = {
                type: 'rgb',
                value: {
                    r: parseInt(colorRInput.value),
                    g: parseInt(colorGInput.value),
                    b: parseInt(colorBInput.value)
                }
            };
        } else {
            color = {
                type: 'hsl',
                value: {
                    h: parseInt(colorHInput.value),
                    s: parseInt(colorSInput.value),
                    l: parseInt(colorLInput.value)
                }
            };
        }

        const newIngredient = new Ingredient(minMixingTime, mixingSpeed, color, structure);
        ingredients[newIngredient.id] = newIngredient; // Voeg toe aan globale lijst

        const ingredientElement = newIngredient.createElement();
        ingredientShelf.appendChild(ingredientElement);

        ingredientElement.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', newIngredient.id);
            setTimeout(() => {
                ingredientElement.classList.add('dragging');
            }, 0);
        });

        ingredientElement.addEventListener('dragend', () => {
            ingredientElement.classList.remove('dragging');
        });

        console.log('Nieuw ingrediënt aangemaakt:', newIngredient);
    });

    // --- Event listener voor het wisselen van kleur input type (RGB/HSL) ---
    colorInputGroup.addEventListener('change', (event) => {
        if (event.target.name === 'colorType') {
            if (event.target.value === 'rgb') {
                rgbInputs.style.display = 'block';
                hslInputs.style.display = 'none';
            } else {
                rgbInputs.style.display = 'none';
                hslInputs.style.display = 'block';
            }
        }
    });


    // --- Event listener voor het aanmaken van een pot ---
    createPotBtn.addEventListener('click', () => {
        const newPot = new Pot();
        pots[newPot.id] = newPot; // Voeg toe aan globale lijst

        const potElement = newPot.createElement();
        potShelf.appendChild(potElement);

        newPot.element = potElement; // Koppel het DOM-element aan de Pot instantie

        // Drag & Drop voor Potten zelf (zodat ze naar mengmachines kunnen worden gesleept)
        potElement.addEventListener('dragstart', (e) => {
            // Voorkom slepen als de pot al gemixt is of bezig is met mengen
            if (newPot.isMixed || potElement.classList.contains('mixing')) {
                e.preventDefault();
                console.warn(`Pot ${newPot.id} kan niet gesleept worden; is al gemixt of wordt gemixt.`);
                return;
            }
            e.dataTransfer.setData('text/plain', newPot.id);
            setTimeout(() => {
                potElement.classList.add('dragging');
            }, 0);
        });

        potElement.addEventListener('dragend', () => {
            potElement.classList.remove('dragging');
        });

        // Drop zone voor ingrediënten in deze pot
        const potContentsElement = potElement.querySelector('.pot-body');
        potContentsElement.addEventListener('dragover', (e) => {
            e.preventDefault();
            potContentsElement.classList.add('drag-over');
        });
        potContentsElement.addEventListener('dragleave', () => {
            potContentsElement.classList.remove('drag-over');
        });
        potContentsElement.addEventListener('drop', (e) => {
            e.preventDefault();
            potContentsElement.classList.remove('drag-over');

            const ingredientId = e.dataTransfer.getData('text/plain');
            const ingredientToDrop = ingredients[ingredientId];
            const targetPot = pots[newPot.id]; // Zorg dat we de juiste pot-instantie hebben

            if (ingredientToDrop && targetPot) {
                if (targetPot.ingredients.length >= 3) {
                    displayNonBlockingMessage('Deze pot kan maximaal 3 ingrediënten bevatten!', 'warning');
                    return;
                }
                if (targetPot.ingredients.length > 0 && ingredientToDrop.mixingSpeed !== targetPot.ingredients[0].mixingSpeed) {
                    displayNonBlockingMessage(`Alleen ingrediënten met mengsnelheid ${targetPot.ingredients[0].mixingSpeed} kunnen worden gecombineerd in deze pot.`, 'warning');
                    return;
                }
                if (targetPot.isMixed) {
                    displayNonBlockingMessage('Deze pot is al gemixt en kan geen nieuwe ingrediënten meer bevatten!', 'warning');
                    return;
                }

                targetPot.addIngredient(ingredientToDrop); // Voeg ingrediënt toe aan de pot-instantie
                // Verwijder het ingrediënt element uit de ingredientShelf
                const ingredientElementToMove = document.querySelector(`[data-ingredient-id="${ingredientId}"]`);
                if (ingredientElementToMove && ingredientElementToMove.parentNode) {
                    ingredientElementToMove.parentNode.removeChild(ingredientElementToMove);
                }
                console.log(`Ingrediënt ${ingredientId} succesvol gedropt op pot ${targetPot.id}.`);
            } else {
                console.warn('Geen geldig ingrediënt of pot gevonden voor drop-actie.');
            }
        });

        console.log('Nieuwe pot aangemaakt:', newPot);
    });

    // --- Event listener voor het aanmaken van Mengmachines ---
    const createMixingMachine = (hallId) => {
        const machineShelf = document.getElementById(`machineShelf${hallId.slice(-1)}`);
        const currentMachinesInHall = Array.from(machineShelf.children).filter(el => el.classList.contains('mixing-machine')).length;

        if (currentMachinesInHall >= 5) {
            displayNonBlockingMessage(`Er kunnen maximaal 5 mengmachines in ${hallId} worden geplaatst.`, 'warning');
            console.warn(`Limiet bereikt voor mengmachines in ${hallId}.`);
            return;
        }

        // Genereer een unieke ID voor de machine
        const newMachineId = `machine-${hallId.slice(-1)}-${currentMachinesInHall + 1}`;
        const newMachine = new MixingMachine(newMachineId, hallId);
        mixingMachines[newMachineId] = newMachine; // Voeg toe aan globale lijst

        machineShelf.appendChild(newMachine.element);
        console.log(`Nieuwe mengmachine ${newMachineId} aangemaakt in ${hallId}.`);
    };

    createMachineBtn1.addEventListener('click', () => createMixingMachine(createMachineBtn1.dataset.hallId));
    createMachineBtn2.addEventListener('click', () => createMixingMachine(createMachineBtn2.dataset.hallId));


    // --- Testingrediënten en potten aanmaken bij opstarten (User Story 13) ---
    function createTestFixtures() {
        // Om de UI inputs te simuleren, zetten we waarden en triggeren we de click event.
        // Ingredient 1: Rood, Snelheid 1, Tijd 2s
        colorRInput.value = 255; colorGInput.value = 0; colorBInput.value = 0; // Rood
        minMixingTimeInput.value = 2000; // 2 seconden
        mixingSpeedInput.value = 1; // Snelheid 1
        structureSelect.value = 'glad';
        createIngredientBtn.click();

        // Ingredient 2: Blauw, Snelheid 1, Tijd 3s
        colorRInput.value = 0; colorGInput.value = 0; colorBInput.value = 255; // Blauw
        minMixingTimeInput.value = 3000; // 3 seconden
        mixingSpeedInput.value = 1; // Snelheid 1
        structureSelect.value = 'korrelig';
        createIngredientBtn.click();

        // Ingredient 3: Groen, Snelheid 2, Tijd 1.5s
        colorRInput.value = 0; colorGInput.value = 255; colorBInput.value = 0; // Groen
        minMixingTimeInput.value = 1500; // 1.5 seconden
        mixingSpeedInput.value = 2; // Snelheid 2 (andere snelheid)
        structureSelect.value = 'slijmerig';
        createIngredientBtn.click();

        // Reset naar standaardwaarden voor nieuwe ingrediënten
        colorRInput.value = 0; colorGInput.value = 0; colorBInput.value = 0;
        minMixingTimeInput.value = 1000;
        mixingSpeedInput.value = 1;
        structureSelect.value = 'glad';
        colorTypeRGB.checked = true; // Zorg dat RGB weer geselecteerd is
        // Trigger de change event voor de kleurinvoer om de weergave te updaten
        colorInputGroup.dispatchEvent(new Event('change', { bubbles: true }));


        // Drie lege potten aanmaken
        for (let i = 0; i < 3; i++) {
            createPotBtn.click();
        }

        // Twee mengmachines aanmaken in Hal 1 (voor het gemak van testen)
        createMixingMachine('mixingHall1');
        createMixingMachine('mixingHall1');
    }

    // Roep de functie aan wanneer de DOM geladen is
    createTestFixtures();


    // --- Functies voor Kleurentest Pagina ---

    /**
     * Handelt de klik op een gemixte pot af om deze als palet te selecteren.
     * @param {MouseEvent} event
     */
    function handleMixedPotClick(event) {
        // Zorg dat alleen gemixte potten geselecteerd kunnen worden
        const clickedPotElement = event.currentTarget;
        if (!clickedPotElement.classList.contains('mixed')) {
            displayNonBlockingMessage('Alleen gemixte potten kunnen als kleurpalet worden geselecteerd!', 'warning');
            return;
        }

        const potId = clickedPotElement.dataset.potId;
        const pot = pots[potId];

        if (pot && pot.mixedColor) {
            // Deselecteer de vorige pot, indien aanwezig
            if (selectedPalettePotElement) {
                selectedPalettePotElement.classList.remove('selected-palette');
            }

            selectedPaletteColor = pot.mixedColor;
            selectedPalettePotElement = clickedPotElement;
            selectedPalettePotElement.classList.add('selected-palette');
            console.log(`Kleur "${selectedPaletteColor}" geselecteerd.`);
            displayNonBlockingMessage(`Kleur geselecteerd: ${selectedPaletteColor}. Klik nu op een vierkantje in het grid om het te vullen.`, 'info');
        } else {
            console.warn('Geen gemixte kleur gevonden voor de geselecteerde pot.');
            resetPaletteSelection();
        }
    }

    /**
     * Handelt de klik op een grid-vierkantje af.
     * Als een palet is geselecteerd, vult het het vierkantje.
     * Anders, als het vierkantje al een kleur heeft, toont het triadische kleuren.
     * @param {MouseEvent} event
     */
    function handleGridSquareClick(event) {
        const clickedSquare = event.currentTarget;
        const currentColor = clickedSquare.dataset.color; // Haal de opgeslagen kleur op

        console.log('Grid square clicked. Current color:', currentColor, 'Selected palette color:', selectedPaletteColor); // DEBUG LOG

        // Als er een palet is geselecteerd, vul het vierkantje
        if (selectedPaletteColor) {
            clickedSquare.style.backgroundColor = selectedPaletteColor;
            clickedSquare.dataset.color = selectedPaletteColor; // Sla de kleur op als data attribuut

            // Reset de paletselectie na het vullen
            resetPaletteSelection();
            console.log(`Vierkantje gevuld met kleur: ${clickedSquare.style.backgroundColor}`);
        }
        // Als GEEN palet is geselecteerd EN het vierkantje heeft AL een kleur, toon triadische kleuren
        else if (!selectedPaletteColor && currentColor) {
            console.log(`Klik op gekleurd vierkantje met kleur: ${currentColor}`);
            const rgbValues = parseRgbString(currentColor); // Converteer "rgb(r, g, b)" string naar {r,g,b}
            console.log('Parsed RGB values:', rgbValues); // DEBUG LOG

            if (rgbValues) {
                const triadicColors = calculateTriadicColors(rgbValues.r, rgbValues.g, rgbValues.b);
                console.log('Calculated triadic colors:', triadicColors);
                showTriadicColorsPopup(clickedSquare, currentColor, triadicColors);
            } else {
                console.error('Kon RGB string niet parsen voor triadische kleuren:', currentColor);
                displayNonBlockingMessage('Fout bij het parsen van de kleur voor triadische analyse.', 'error');
            }
        } else {
            displayNonBlockingMessage('Selecteer eerst een gemixte pot als kleurpalet, of klik op een gekleurd vierkantje om triadische kleuren te zien.', 'info');
            console.warn('Geen kleur geselecteerd om het vierkantje te vullen, en vierkantje is leeg.');
        }
    }

    /**
     * Reset de geselecteerde paletkleur en de visuele selectie.
     */
    function resetPaletteSelection() {
        if (selectedPalettePotElement) {
            selectedPalettePotElement.classList.remove('selected-palette');
        }
        selectedPaletteColor = null;
        selectedPalettePotElement = null;
        console.log('Geselecteerde kleurpalet gewist.');
        displayNonBlockingMessage('Geselecteerde kleurpalet gewist.', 'neutral');
        // Verwijder eventuele openstaande popups
        const existingPopup = document.querySelector('.triadic-popup');
        if (existingPopup) {
            existingPopup.remove();
        }
    }

    /**
     * Display a non-blocking message to the user.
     * @param {string} message The message to display.
     * @param {string} type The type of message (e.g., 'info', 'warning', 'error', 'neutral').
     */
    function displayNonBlockingMessage(message, type = 'info') {
        let messageBox = document.getElementById('app-message-box');
        if (!messageBox) {
            messageBox = document.createElement('div');
            messageBox.id = 'app-message-box';
            messageBox.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                padding: 15px 25px;
                border-radius: 8px;
                box-shadow: 0 4px 10px rgba(0,0,0,0.2);
                z-index: 1000;
                font-size: 1em;
                color: white;
                opacity: 0;
                transform: translateY(-20px);
                transition: opacity 0.3s ease-out, transform 0.3s ease-out;
                max-width: 300px;
                text-align: center;
            `;
            appContainer.appendChild(messageBox); // Voeg toe aan de app-container
        }

        // Set background based on type
        switch(type) {
            case 'info':
                messageBox.style.backgroundColor = '#007bff';
                break;
            case 'warning':
                messageBox.style.backgroundColor = '#ffc107';
                messageBox.style.color = '#333'; // Donkere tekst voor waarschuwing
                break;
            case 'error':
                messageBox.style.backgroundColor = '#dc3545';
                break;
            case 'neutral':
            default:
                messageBox.style.backgroundColor = '#6c757d';
                break;
        }

        messageBox.textContent = message;
        messageBox.style.opacity = 1;
        messageBox.style.transform = 'translateY(0)';

        // Hide after 3 seconds
        setTimeout(() => {
            messageBox.style.opacity = 0;
            messageBox.style.transform = 'translateY(-20px)';
            // Remove from DOM after transition to clean up
            setTimeout(() => {
                if (messageBox.parentNode) {
                    messageBox.parentNode.removeChild(messageBox);
                }
            }, 300); // Wacht tot de fade-out voor verwijdering
        }, 3000);
    }

    /**
     * Haalt RGB waarden op uit een "rgb(r, g, b)" string.
     * @param {string} rgbString De RGB kleurstring.
     * @returns {{r: number, g: number, b: number}|null} RGB object of null als ongeldig.
     */
    function parseRgbString(rgbString) {
        const match = rgbString.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
        if (match) {
            return {
                r: parseInt(match[1]),
                g: parseInt(match[2]),
                b: parseInt(match[3])
            };
        }
        return null;
    }

    /**
     * Berekent de twee triadische kleuren op basis van een gegeven RGB kleur.
     * @param {number} r Roodwaarde (0-255).
     * @param {number} g Groenwaarde (0-255).
     * @param {number} b Blauwwaarde (0-255).
     * @returns {Array<string>} Een array van twee CSS RGB kleurstrings voor de triadische kleuren.
     */
    function calculateTriadicColors(r, g, b) {
        const hsl = RGBToHSL(r, g, b); // Converteer naar HSL
        const h1 = (hsl.h + 120) % 360; // Eerste triadische kleur
        const h2 = (hsl.h + 240) % 360; // Tweede triadische kleur

        const triadic1Rgb = HSLToRGB(h1, hsl.s, hsl.l);
        const triadic2Rgb = HSLToRGB(h2, hsl.s, hsl.l);

        return [
            `rgb(${triadic1Rgb.r}, ${triadic1Rgb.g}, ${triadic1Rgb.b})`,
            `rgb(${triadic2Rgb.r}, ${triadic2Rgb.g}, ${triadic2Rgb.b})`
        ];
    }

    /**
     * Toont een niet-blokkerende popup met de originele kleur en triadische kleuren.
     * @param {HTMLElement} targetSquare Het grid-vierkantje waarop is geklikt.
     * @param {string} originalColorRgbString De originele RGB kleurstring.
     * @param {Array<string>} triadicColorsRgb Een array met de twee triadische RGB kleurstrings.
     */
    function showTriadicColorsPopup(targetSquare, originalColorRgbString, triadicColorsRgb) {
        console.log('Attempting to show triadic colors popup.'); // DEBUG LOG
        // Verwijder eventuele openstaande popups eerst
        const existingPopup = document.querySelector('.triadic-popup');
        if (existingPopup) {
            existingPopup.remove();
            console.log('Existing popup removed.'); // DEBUG LOG
        }

        const popup = document.createElement('div');
        popup.classList.add('triadic-popup');

        const originalRgb = parseRgbString(originalColorRgbString);
        const originalHsl = RGBToHSL(originalRgb.r, originalRgb.g, originalRgb.b);

        let contentHTML = `
            <div class="popup-title">Kleuranalyse</div>
            <div class="color-details">
                <h4>Geselecteerde Kleur:</h4>
                <div class="color-swatch-group">
                    <div class="color-swatch" style="background-color: ${originalColorRgbString};"></div>
                    <div class="color-values">
                        RGB: (${originalRgb.r}, ${originalRgb.g}, ${originalRgb.b})<br>
                        HSL: (${originalHsl.h}°, ${originalHsl.s}%, ${originalHsl.l}%)
                    </div>
                </div>
            </div>
            <div class="color-details">
                <h4>Triadische Kleuren:</h4>
        `;

        triadicColorsRgb.forEach((colorRgbString, index) => {
            const rgb = parseRgbString(colorRgbString);
            const hsl = RGBToHSL(rgb.r, rgb.g, rgb.b);
            contentHTML += `
                <div class="color-swatch-group">
                    <div class="color-swatch" style="background-color: ${colorRgbString};"></div>
                    <div class="color-values">
                        RGB: (${rgb.r}, ${rgb.g}, ${rgb.b})<br>
                        HSL: (${hsl.h}°, ${hsl.s}%, ${hsl.l}%)
                    </div>
                </div>
            `;
        });

        contentHTML += `</div>`; // Close color-details for triadic
        popup.innerHTML = contentHTML;

        // Position the popup next to the clicked square
        // Belangrijk: Voeg de popup toe aan document.body zodat deze boven alles kan zweven
        document.body.appendChild(popup);
        console.log('Popup element appended to body:', popup); // DEBUG LOG

        const squareRect = targetSquare.getBoundingClientRect();
        // Na toevoegen aan DOM, kunnen we de popup's afmetingen krijgen
        const popupRect = popup.getBoundingClientRect();
        console.log('Square Rect:', squareRect, 'Popup Rect (initial):', popupRect); // DEBUG LOG

        // Standaard positie: rechts van het vierkantje, uitgelijnd met de bovenkant
        let leftPos = squareRect.right + 10; // 10px marge
        let topPos = squareRect.top;

        // Controleer of de popup buiten beeld gaat aan de rechterkant
        if (leftPos + popupRect.width > window.innerWidth - 20) { // 20px marge vanaf rechterrand
            leftPos = squareRect.left - popupRect.width - 10; // Plaats links van het vierkantje
            // Als het dan nog steeds buiten beeld gaat aan de linkerkant (zeer smal scherm)
            if (leftPos < 20) {
                leftPos = (window.innerWidth - popupRect.width) / 2; // Centreer horizontaal
            }
        }

        // Controleer of de popup buiten beeld gaat aan de onderkant
        if (topPos + popupRect.height > window.innerHeight - 20) { // 20px marge vanaf onderrand
            topPos = window.innerHeight - popupRect.height - 20; // Plaats onderaan het scherm
            // Als het dan nog steeds buiten beeld gaat aan de bovenkant (zeer kort scherm)
            if (topPos < 20) {
                topPos = 20; // Plaats bovenaan het scherm
            }
        }

        // Pas de berekende posities toe, rekening houdend met scrollpositie (voor 'fixed' position is window.scrollX/Y niet nodig)
        // Fixed position is t.o.v. de viewport, dus we hoeven scroll niet toe te voegen.
        popup.style.left = `${leftPos}px`;
        popup.style.top = `${topPos}px`;
        popup.style.opacity = 1; // Maak zichtbaar
        console.log(`Popup positioned at left: ${leftPos}, top: ${topPos}. Opacity: 1.`); // DEBUG LOG

        // Verwijder popup als er buiten wordt geklikt
        const clickOutsideHandler = (e) => {
            if (!popup.contains(e.target) && e.target !== targetSquare) {
                popup.remove();
                document.removeEventListener('click', clickOutsideHandler);
                console.log('Popup removed by outside click.'); // DEBUG LOG
            }
        };
        // Gebruik setTimeout om te voorkomen dat de huidige klik de popup direct sluit
        setTimeout(() => {
            document.addEventListener('click', clickOutsideHandler);
        }, 0);
    }


    // --- De MixedPotShelf moet de click listener krijgen voor de potten ---
    // Gebruik MutationObserver om te detecteren wanneer nieuwe potten worden toegevoegd
    const observer = new MutationObserver((mutationsList) => {
        for(const mutation of mutationsList) {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach(node => {
                    // Controleer of het een element is en de klasse 'pot' bevat
                    if (node.nodeType === 1 && node.classList.contains('pot')) {
                        // Voeg de click listener alleen toe als de pot gemixt is (status is 'mixed')
                        // De validatie in handleMixedPotClick is een extra beveiliging.
                        if (node.classList.contains('mixed')) {
                             node.addEventListener('click', handleMixedPotClick);
                             console.log(`Click listener toegevoegd aan nieuwe gemixte pot: ${node.id}`);
                        } else {
                            console.log(`Nieuwe pot ${node.id} gedetecteerd, maar is nog niet gemixt. Geen click listener toegevoegd voor palet.`);
                        }
                    }
                });
            }
        }
    });

    // Start de observer op de mixedPotShelf
    const mixedPotShelfForObserver = document.getElementById('mixedPotShelf');
    if (mixedPotShelfForObserver) {
        observer.observe(mixedPotShelfForObserver, { childList: true });
    } else {
        console.error('Mixed Pot Shelf niet gevonden voor observer. Functionaliteit voor paletselectie kan beperkt zijn.');
    }

});
