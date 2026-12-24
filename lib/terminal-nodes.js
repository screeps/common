// Placement rules for natural terminal nodes, shared by room generation, initial
// population and node respawn in the MMO and standalone servers.

const C = require('./constants');

/** Preferred minimum Chebyshev distance between a node and any blocker. */
const PREFERRED_BLOCKER_CLEARANCE = 3;

/** Minimum distance in rooms too cramped to have a position with the preferred one. */
const BLOCKER_CLEARANCE = 2;

/** Random tiles tried before scanning the whole room. */
const SAMPLE_ATTEMPTS = 100;

const blockerTypes = new Set([
    C.STRUCTURE_PORTAL,
    'deposit',
    C.STRUCTURE_POWER_BANK,
    'source',
    'mineral',
    C.STRUCTURE_CONTROLLER,
    C.STRUCTURE_KEEPER_LAIR
]);

/**
 * @param {Array|Object} objects Room objects as an array or a map by ID.
 * @returns {{x: number, y: number}[]} Positions of the blockers among the objects.
 */
exports.getBlockerPositions = function(objects) {
    const result = [];
    const list = Array.isArray(objects) ? objects : Object.keys(objects || {}).map(id => objects[id]);
    for(const object of list) {
        if(object && blockerTypes.has(object.type)) {
            result.push({x: object.x, y: object.y});
        }
    }
    return result;
};

/**
 * @param {string|ArrayLike<number>|function(number, number): number} terrain Room terrain:
 *     a 2500-character string or array of terrain masks indexed by y*50+x, or a function of x and y.
 * @returns {function(number, number): number} Terrain mask accessor.
 */
function terrainAccessor(terrain) {
    if(typeof terrain == 'function') {
        return terrain;
    }
    if(typeof terrain == 'string' && terrain.length == 2500) {
        return (x, y) => terrain.charCodeAt(y * 50 + x) - 48;
    }
    if(terrain && typeof terrain == 'object' && terrain.length == 2500) {
        return (x, y) => terrain[y * 50 + x];
    }
    throw new Error('Invalid room terrain');
}

function isWall(getTerrain, x, y) {
    return (getTerrain(x, y) & C.TERRAIN_MASK_WALL) !== 0;
}

function checkPosition(getTerrain, x, y, blockers, clearance) {
    if(!(x >= 1 && x <= 48 && y >= 1 && y <= 48) || !isWall(getTerrain, x, y)) {
        return false;
    }

    let hasOpenNeighbor = false;
    for(let dx = -1; dx <= 1 && !hasOpenNeighbor; dx++) {
        for(let dy = -1; dy <= 1; dy++) {
            if((dx || dy) && !isWall(getTerrain, x + dx, y + dy)) {
                hasOpenNeighbor = true;
                break;
            }
        }
    }
    if(!hasOpenNeighbor) {
        return false;
    }

    for(const blocker of blockers) {
        if(Math.max(Math.abs(blocker.x - x), Math.abs(blocker.y - y)) < clearance) {
            return false;
        }
    }
    return true;
}

function findAllPositions(getTerrain, blockers, clearance) {
    const positions = [];
    for(let y = 0; y < 50; y++) {
        for(let x = 0; x < 50; x++) {
            if(checkPosition(getTerrain, x, y, blockers, clearance)) {
                positions.push({x, y});
            }
        }
    }
    return positions;
}

/**
 * Chooses a random valid node position: samples random tiles first and falls back to
 * a full scan, so that a valid position is found whenever one exists. The clearance is
 * reduced to BLOCKER_CLEARANCE only if the room has no position with the preferred one.
 * @param terrain Room terrain, see terrainAccessor.
 * @param {{x: number, y: number}[]} blockers Blocker positions, see getBlockerPositions.
 * @param {object} [options]
 * @param {function(): number} [options.random] Random number generator in [0, 1).
 * @param {number} [options.attempts] Random tiles to try before the full scan.
 * @returns {{x: number, y: number}|null} The position, or null if the room has none.
 */
exports.findNodePosition = function(terrain, blockers, {random = Math.random, attempts = SAMPLE_ATTEMPTS} = {}) {
    const getTerrain = terrainAccessor(terrain);
    blockers = blockers || [];

    for(let i = 0; i < attempts; i++) {
        const x = Math.floor(random() * 50), y = Math.floor(random() * 50);
        if(checkPosition(getTerrain, x, y, blockers, PREFERRED_BLOCKER_CLEARANCE)) {
            return {x, y};
        }
    }

    let positions = findAllPositions(getTerrain, blockers, PREFERRED_BLOCKER_CLEARANCE);
    if(!positions.length) {
        positions = findAllPositions(getTerrain, blockers, BLOCKER_CLEARANCE);
    }
    if(!positions.length) {
        return null;
    }
    return positions[Math.min(positions.length - 1, Math.floor(random() * positions.length))];
};

exports.BLOCKER_CLEARANCE = BLOCKER_CLEARANCE;
