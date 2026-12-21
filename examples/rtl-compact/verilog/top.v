module top(input a,b,c,s0,s1,output f,q);
assign f = a & b & c;
assign q = s1 ? c : s0 ? b : a;
endmodule