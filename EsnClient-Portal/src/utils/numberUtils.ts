/**
 * Sanitizes a potential concatenated numeric string from the backend.
 * Example: "025000.005000.00" -> 30000
 */
export const sanitizeConcatenatedNumber = (val: any): number => {
    if (val === null || val === undefined) return 0;

    if (typeof val === 'string' || (val && val.toString().includes('.'))) {
        const rawValue = String(val);
        // Check for concatenation bug (multiple dots)
        if ((rawValue.match(/\./g) || []).length > 1) {
            const components = rawValue.match(/\d+(\.\d+)?/g);
            return components ? components.reduce((acc, v) => acc + parseFloat(v), 0) : (parseFloat(rawValue) || 0);
        }
        return parseFloat(rawValue) || 0;
    }

    const num = Number(val);
    return isNaN(num) ? 0 : num;
};
