const {endpoint} = require('../lib/support')
module.exports = endpoint()

module.exports=require('../lib/maintenance.cjs').guard(module.exports)
