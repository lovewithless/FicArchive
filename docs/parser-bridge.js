/* Owner: Work. Compatibility adapter for prototype UI and contract v1 parser. */
function parseBook(blob,path,hint='',knownHash){return FicArchiveParser.parseFile(blob,path,hint,knownHash)}
function sha(blob){return FicArchiveParser.fingerprint(blob)}
const Zip=FicArchiveParser.Zip,MAX_FILE=FicArchiveParser.limits.maxFile;
function docHTML(text){return FicArchiveParser.docHTML(text)}
